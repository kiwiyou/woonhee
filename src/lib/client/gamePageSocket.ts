import type {
  ActionHandlers,
  GameOptions,
  GameSignals,
  Navigate,
  RoundViewState,
  RuntimeRefs,
  ServerHandlers,
  WsClientMessage,
  WsServerMessage,
} from "./gamePageTypes";
import { type Setter, onCleanup } from "solid-js";
import {
  buildWsUrl,
  parseStoredOptions,
  sessionTokenKey,
  updateRoundStage,
} from "./gamePageState";

interface ServerHandlerContext {
  refs: RuntimeRefs;
  send: (message: WsClientMessage) => void;
  signals: GameSignals;
}

interface DispatchInput {
  handlers: ServerHandlers;
  message: WsServerMessage;
}

interface SendInput {
  message: WsClientMessage;
  refs: RuntimeRefs;
}

interface SocketListenerContext {
  handlers: ServerHandlers;
  refs: RuntimeRefs;
  send: (message: WsClientMessage) => void;
  signals: GameSignals;
}

interface ActionContext {
  handlers: ServerHandlers;
  navigate: Navigate;
  refs: RuntimeRefs;
  roundViewState: RoundViewState;
  send: (message: WsClientMessage) => void;
  signals: GameSignals;
}

export const createRuntimeRefs = (): RuntimeRefs => ({
  localOptions: null,
  shouldAutoStart: false,
  ws: null,
});

export const createServerHandlers = (context: ServerHandlerContext): ServerHandlers => ({
  "error": (message): void => {
    context.signals.setError(message.payload.message);
  },
  "game.ended": (message): void => {
    context.signals.setSummary(message.payload);
    context.signals.setRound(null);
    context.signals.setRoundPane(null);
  },
  "round.ended": (message): void => {
    context.signals.setRoundEnd(message.payload);
  },
  "round.stage": (message): void => {
    context.signals.setRoundPane((previous) => updateRoundStage(previous, message.payload));
    context.signals.setRound((previous) => updateRoundStage(previous, message.payload));
  },
  "round.started": (message): void => {
    context.signals.setRound(message.payload);
    context.signals.setRoundPane(message.payload);
    context.signals.setRoundEnd(null);
    context.signals.setError(null);
    context.signals.setAnswer("");
  },
  "session.created": (message): void => {
    sessionStorage.setItem(sessionTokenKey, message.payload.token);
    if (context.refs.shouldAutoStart) {
      context.refs.shouldAutoStart = false;
      context.send({ type: "game.start" });
    }
  },
  "state.snapshot": (message): void => {
    context.signals.setSession(message.payload);
    context.signals.setRound(message.payload.round ?? null);
    if (message.payload.round) {
      context.signals.setRoundPane(message.payload.round);
    } else if (message.payload.status !== "round_result") {
      context.signals.setRoundPane(null);
    }
    if (message.payload.status === "game_over") {
      context.signals.setSummary({
        correctCount: message.payload.correctCount,
        history: message.payload.history,
        totalRounds: message.payload.totalPlayed,
      });
    }
  },
});

const dispatchServerMessage = (input: DispatchInput): void => {
  const handler = input.handlers[input.message.type];
  if (!handler) {
    return;
  }
  handler(input.message as never);
};

export const sendMessage = (input: SendInput): void => {
  if (!input.refs.ws || input.refs.ws.readyState !== WebSocket.OPEN) {
    return;
  }

  input.refs.ws.send(JSON.stringify(input.message));
};

const sendResumeOrCreate = (context: Pick<SocketListenerContext, "refs" | "send">): void => {
  const token = sessionStorage.getItem(sessionTokenKey);
  if (token) {
    context.refs.shouldAutoStart = false;
    context.send({ payload: { token }, type: "session.resume" });
    return;
  }

  context.refs.shouldAutoStart = true;
  context.send({
    payload: {
      options: context.refs.localOptions as GameOptions,
    },
    type: "session.create",
  });
};

const attachSocketListeners = (context: SocketListenerContext): void => {
  const socket = context.refs.ws;
  if (!socket) {
    return;
  }

  socket.addEventListener("open", (): void => {
    context.signals.setConnection("connected");
    sendResumeOrCreate(context);
  });

  socket.addEventListener("message", (event): void => {
    try {
      dispatchServerMessage({
        handlers: context.handlers,
        message: JSON.parse(event.data) as WsServerMessage,
      });
    } catch {
      context.signals.setError("서버 메시지를 해석할 수 없습니다.");
    }
  });

  socket.addEventListener("close", (): void => {
    context.signals.setConnection("disconnected");
  });

  socket.addEventListener("error", (): void => {
    context.signals.setConnection("disconnected");
    context.signals.setError("서버 연결에 실패했습니다.");
  });
};

const connectSocket = (context: SocketListenerContext): void => {
  if (!context.refs.localOptions) {
    return;
  }

  context.signals.setConnection("connecting");
  context.refs.ws = new WebSocket(buildWsUrl());
  attachSocketListeners(context);
};

const startClockLoop = (setClock: Setter<number>): (() => void) => {
  let frameId = requestAnimationFrame(function tick(): void {
    setClock(Date.now());
    frameId = requestAnimationFrame(tick);
  });

  return (): void => {
    cancelAnimationFrame(frameId);
  };
};

export const createActionHandlers = (context: ActionContext): ActionHandlers => {
  const mount = (): void => {
    context.refs.localOptions = parseStoredOptions();
    if (!context.refs.localOptions) {
      context.navigate("/");
      return;
    }

    connectSocket(context);
    const stopClock = startClockLoop(context.signals.setClock);
    onCleanup((): void => {
      stopClock();
      context.refs.ws?.close();
    });
  };

  const submitAnswer = (event: Event): void => {
    event.preventDefault();
    const currentRound = context.signals.round();
    if (
      !currentRound ||
      context.signals.roundEnd() ||
      context.signals.summary() ||
      context.roundViewState.isRoundStarting()
    ) {
      return;
    }

    const currentAnswer = context.signals.answer();
    context.signals.setAnswer("");
    context.send({
      payload: {
        clientRoundId: currentRound.roundId,
        text: currentAnswer,
      },
      type: "answer.submit",
    });
  };

  const stopGame = (): void => context.send({ type: "game.stop" });

  const replaySameOptions = (): void => {
    context.signals.setRound(null);
    context.signals.setRoundPane(null);
    context.signals.setSummary(null);
    context.signals.setRoundEnd(null);
    context.signals.setError(null);
    context.send({ payload: { sameOptions: true }, type: "game.replay" });
  };

  const backToTitle = (): void => {
    context.refs.ws?.close();
    context.navigate("/");
  };

  return {
    backToTitle,
    mount,
    replaySameOptions,
    stopGame,
    submitAnswer,
  };
};
