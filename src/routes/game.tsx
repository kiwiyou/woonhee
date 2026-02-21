import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal, onCleanup, onMount } from "solid-js";
import type {
  GameOptions,
  PublicSessionState,
  RoundHistoryEntry,
  RoundPublicState,
  WsClientMessage,
  WsServerMessage,
} from "../lib/types";

const sessionOptionsKey = "woonhee-options";
const sessionTokenKey = "woonhee-session-token";

type RoundEndedPayload = Extract<WsServerMessage, { type: "round.ended" }>;
type GameEndedPayload = Extract<WsServerMessage, { type: "game.ended" }>;

const parseStoredOptions = (): GameOptions | null => {
  const raw = sessionStorage.getItem(sessionOptionsKey);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as GameOptions;
    if (!parsed || (parsed.mode !== "choseong" && parsed.mode !== "woonja")) {
      return null;
    }

    if (!parsed.rounds || (parsed.rounds.type !== "finite" && parsed.rounds.type !== "infinite")) {
      return null;
    }

    if (
      parsed.rounds.type === "finite" &&
      (!Number.isInteger(parsed.rounds.count) || parsed.rounds.count < 1)
    ) {
      return null;
    }

    if (!Number.isInteger(parsed.roundTimeSec) || parsed.roundTimeSec < 5) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
};

const buildWsUrl = (): string => {
  const envUrl = import.meta.env.VITE_WS_URL as string | undefined;
  if (envUrl) {
    return envUrl;
  }

  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${window.location.hostname}:3001/ws`;
};

const mergePromptWithPartialReveal = (prompt: string, partial?: string): string => {
  if (!partial) {
    return prompt;
  }

  const promptChars = [...prompt];
  const partialChars = [...partial];
  const limit = Math.min(promptChars.length, partialChars.length);

  for (let i = 0; i < limit; i += 1) {
    const revealChar = partialChars[i];
    if (revealChar && revealChar !== "◯" && revealChar.trim().length > 0) {
      promptChars[i] = revealChar;
    }
  }

  return promptChars.join("");
};

export default function GamePage() {
  const navigate = useNavigate();

  const [connection, setConnection] = createSignal<"connecting" | "connected" | "disconnected">(
    "connecting",
  );
  const [session, setSession] = createSignal<PublicSessionState | null>(null);
  const [round, setRound] = createSignal<RoundPublicState | null>(null);
  const [roundPane, setRoundPane] = createSignal<RoundPublicState | null>(null);
  const [roundEnd, setRoundEnd] = createSignal<RoundEndedPayload["payload"] | null>(null);
  const [summary, setSummary] = createSignal<GameEndedPayload["payload"] | null>(null);
  const [answer, setAnswer] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);
  const [clock, setClock] = createSignal(Date.now());

  let ws: WebSocket | null = null;
  let localOptions: GameOptions | null = null;
  let shouldAutoStart = false;

  const timeLeftMs = createMemo(() => {
    const currentRound = round();
    if (!currentRound) {
      return 0;
    }

    const effectiveNow = Math.max(clock(), currentRound.startedAt);
    return Math.max(0, currentRound.endsAt - effectiveNow);
  });

  const timeProgressPercent = createMemo(() => {
    const currentRound = round();
    if (!currentRound) {
      return 0;
    }

    const totalMs = currentRound.endsAt - currentRound.startedAt;
    if (totalMs <= 0) {
      return 0;
    }

    return Math.max(0, Math.min(100, (timeLeftMs() / totalMs) * 100));
  });

  const timeLeftText = createMemo(() => {
    return `${(timeLeftMs() / 1000).toFixed(1)}초`;
  });

  const shownHistory = createMemo<RoundHistoryEntry[]>(() => {
    const ended = summary();
    if (ended) {
      return ended.history;
    }

    return session()?.history ?? [];
  });

  const isRoundStarting = createMemo(() => {
    const currentRound = round();
    if (!currentRound) {
      return false;
    }
    return clock() < currentRound.startedAt;
  });

  const displayPrompt = createMemo(() => {
    const paneRound = roundPane();
    if (!paneRound) {
      return "";
    }

    if (isRoundStarting()) {
      return `라운드 ${paneRound.roundNumber}`;
    }

    const ended = roundEnd();
    if (ended) {
      return ended.correctAnswer;
    }

    return mergePromptWithPartialReveal(paneRound.prompt, paneRound.revealed.partial);
  });

  const promptPaneToneClass = createMemo(() => {
    const ended = roundEnd();
    if (!ended) {
      return "border-amber-200 bg-amber-50 text-slate-900";
    }

    return ended.wasCorrect
      ? "border-green-400 bg-green-100 text-green-900"
      : "border-red-400 bg-red-100 text-red-900";
  });

  const shouldShowTimer = createMemo(() => {
    return Boolean(round()) && !roundEnd();
  });

  const timerBarPercent = createMemo(() => {
    return shouldShowTimer() ? timeProgressPercent() : 0;
  });

  const send = (message: WsClientMessage): void => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return;
    }

    ws.send(JSON.stringify(message));
  };

  const handleServerMessage = (message: WsServerMessage): void => {
    switch (message.type) {
      case "session.created": {
        sessionStorage.setItem(sessionTokenKey, message.payload.token);
        if (shouldAutoStart) {
          shouldAutoStart = false;
          send({ type: "game.start" });
        }
        return;
      }

      case "state.snapshot": {
        setSession(message.payload);
        setRound(message.payload.round ?? null);
        if (message.payload.round) {
          setRoundPane(message.payload.round);
        } else if (message.payload.status === "lobby" || message.payload.status === "game_over") {
          setRoundPane(null);
        }

        if (message.payload.status === "game_over") {
          setSummary({
            correctCount: message.payload.correctCount,
            totalRounds: message.payload.totalPlayed,
            history: message.payload.history,
          });
        }
        return;
      }

      case "round.started": {
        setRound(message.payload);
        setRoundPane(message.payload);
        setRoundEnd(null);
        setError(null);
        setAnswer("");
        return;
      }

      case "round.stage": {
        setRoundPane((previous) => {
          if (!previous || previous.roundId !== message.payload.roundId) {
            return previous;
          }

          return {
            ...previous,
            revealed: {
              ...previous.revealed,
              [message.payload.stage]: message.payload.data,
            },
          };
        });

        setRound((previous) => {
          if (!previous || previous.roundId !== message.payload.roundId) {
            return previous;
          }

          return {
            ...previous,
            revealed: {
              ...previous.revealed,
              [message.payload.stage]: message.payload.data,
            },
          };
        });
        return;
      }

      case "round.ended": {
        setRoundEnd(message.payload);
        return;
      }

      case "game.ended": {
        setSummary(message.payload);
        setRound(null);
        setRoundPane(null);
        return;
      }

      case "error": {
        setError(message.payload.message);
        return;
      }

      case "pong":
        return;

      default:
        return;
    }
  };

  const connect = (): void => {
    if (!localOptions) {
      return;
    }

    setConnection("connecting");
    ws = new WebSocket(buildWsUrl());

    ws.addEventListener("open", () => {
      setConnection("connected");
      const token = sessionStorage.getItem(sessionTokenKey);

      if (token) {
        shouldAutoStart = false;
        send({
          type: "session.resume",
          payload: { token },
        });
        return;
      }

      shouldAutoStart = true;
      send({
        type: "session.create",
        payload: {
          options: localOptions as GameOptions,
        },
      });
    });

    ws.addEventListener("message", (event) => {
      try {
        const parsed = JSON.parse(event.data) as WsServerMessage;
        handleServerMessage(parsed);
      } catch {
        setError("서버 메시지를 해석할 수 없습니다.");
      }
    });

    ws.addEventListener("close", () => {
      setConnection("disconnected");
    });

    ws.addEventListener("error", () => {
      setConnection("disconnected");
      setError("서버 연결에 실패했습니다.");
    });
  };

  const submitAnswer = (event: Event) => {
    event.preventDefault();
    const currentRound = round();
    if (!currentRound || roundEnd() || summary() || isRoundStarting()) {
      return;
    }

    send({
      type: "answer.submit",
      payload: {
        text: answer(),
        clientRoundId: currentRound.roundId,
      },
    });
  };

  const stopGame = () => {
    send({ type: "game.stop" });
  };

  const replaySameOptions = () => {
    setRound(null);
    setRoundPane(null);
    setSummary(null);
    setRoundEnd(null);
    setError(null);
    send({
      type: "game.replay",
      payload: {
        sameOptions: true,
      },
    });
  };

  const backToTitle = () => {
    ws?.close();
    navigate("/");
  };

  onMount(() => {
    localOptions = parseStoredOptions();
    if (!localOptions) {
      navigate("/");
      return;
    }

    connect();

    let frameId = 0;
    const tick = () => {
      setClock(Date.now());
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);

    onCleanup(() => {
      cancelAnimationFrame(frameId);
      ws?.close();
    });
  });

  return (
    <main class="page-shell">
      <section class="panel relative space-y-5">
        <header class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-sm uppercase text-orange-700">WOONHEE GAME</p>
            <h1 class="text-3xl md:text-4xl">실시간 퀴즈 플레이</h1>
          </div>
          <div class="flex items-center gap-2 text-sm">
            <span
              class={`rounded-full px-3 py-1 font-bold ${
                connection() === "connected"
                  ? "bg-green-100 text-green-800"
                  : connection() === "connecting"
                    ? "bg-yellow-100 text-yellow-800"
                    : "bg-red-100 text-red-800"
              }`}
            >
              {connection() === "connected"
                ? "연결됨"
                : connection() === "connecting"
                  ? "연결 중"
                  : "연결 끊김"}
            </span>
            <button
              class="rounded-lg border border-slate-300 px-3 py-1 hover:border-orange-500"
              onClick={backToTitle}
              type="button"
            >
              타이틀
            </button>
          </div>
        </header>

        {error() && <p class="rounded-lg bg-red-100 px-3 py-2 text-red-700">{error()}</p>}

        {session() && (
          <div class="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4">
            <div>
              <p class="text-xs text-slate-500">모드</p>
              <p class="text-lg">
                {session()?.options.mode === "choseong" ? "초성퀴즈" : "운자퀴즈"}
              </p>
            </div>
            <div>
              <p class="text-xs text-slate-500">현재 라운드</p>
              <p class="text-lg">{session()?.currentRound}</p>
            </div>
            <div>
              <p class="text-xs text-slate-500">정답</p>
              <p class="text-lg">{session()?.correctCount}</p>
            </div>
            <div>
              <p class="text-xs text-slate-500">총 진행</p>
              <p class="text-lg">{session()?.totalPlayed}</p>
            </div>
          </div>
        )}

        {roundPane() && !summary() && (
          <section class="space-y-4 rounded-xl border border-slate-300 bg-white p-4">
            <div class="flex items-center justify-between gap-3">
              <h2 class="text-2xl">문제</h2>
              <p class="min-w-[5.5rem] text-right text-lg tabular-nums text-slate-700">
                {timeLeftText()}
              </p>
            </div>

            <div class="h-3 overflow-hidden rounded-full bg-slate-200">
              <div
                class="h-full rounded-full bg-gradient-to-r from-emerald-500 via-lime-500 to-amber-400 transition-[width] duration-200 ease-linear"
                style={{ width: `${timerBarPercent()}%` }}
              />
            </div>

            <p
              class={`rounded-xl border px-4 py-5 text-center font-mono text-4xl tracking-[0.25em] md:text-5xl ${promptPaneToneClass()}`}
            >
              {displayPrompt()}
            </p>

            <div class="grid gap-2">
              {roundPane()?.revealed.hint1 && (
                <p class="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2">
                  힌트 1: {roundPane()?.revealed.hint1}
                </p>
              )}
              {roundPane()?.revealed.hint2 && (
                <p class="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2">
                  힌트 2: {roundPane()?.revealed.hint2}
                </p>
              )}
              {roundEnd() && (
                <p class="rounded-lg border border-slate-300 bg-slate-100 px-3 py-2">
                  의미: {roundEnd()?.meaning}
                </p>
              )}
            </div>

            <form class="flex flex-col gap-3 md:flex-row" onSubmit={submitAnswer}>
              <input
                class="w-full rounded-lg border border-slate-300 px-3 py-2 text-lg"
                onInput={(event) => setAnswer(event.currentTarget.value)}
                placeholder="정답을 정확히 입력하세요"
                value={answer()}
              />
              <button
                class="rounded-lg bg-green-700 px-5 py-2 text-white hover:bg-green-800"
                type="submit"
              >
                제출
              </button>
            </form>
          </section>
        )}

        {summary() ? (
          <section class="space-y-4 rounded-xl border-2 border-orange-300 bg-orange-50 p-4">
            <h2 class="text-3xl">게임 종료</h2>
            <p class="text-lg">
              점수: <strong>{summary()?.correctCount}</strong> / {summary()?.totalRounds}
            </p>

            <div class="overflow-x-auto">
              <table class="min-w-full border-collapse text-sm">
                <thead>
                  <tr class="bg-orange-200">
                    <th class="border border-orange-300 px-2 py-1">라운드</th>
                    <th class="border border-orange-300 px-2 py-1">문제</th>
                    <th class="border border-orange-300 px-2 py-1">정답</th>
                    <th class="border border-orange-300 px-2 py-1">결과</th>
                  </tr>
                </thead>
                <tbody>
                  {shownHistory().map((entry) => (
                    <tr key={`${entry.roundNumber}-${entry.correctAnswer}`}>
                      <td class="border border-orange-200 px-2 py-1 text-center">
                        {entry.roundNumber}
                      </td>
                      <td class="border border-orange-200 px-2 py-1">{entry.displayedPrompt}</td>
                      <td class="border border-orange-200 px-2 py-1">{entry.correctAnswer}</td>
                      <td class="border border-orange-200 px-2 py-1">
                        {entry.isCorrect ? "정답" : "오답"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                class="rounded-lg bg-orange-600 px-4 py-2 text-white hover:bg-orange-700"
                onClick={replaySameOptions}
                type="button"
              >
                같은 옵션으로 다시
              </button>
              <button
                class="rounded-lg border border-slate-400 px-4 py-2 hover:border-slate-700"
                onClick={backToTitle}
                type="button"
              >
                타이틀로
              </button>
            </div>
          </section>
        ) : (
          <div class="flex justify-end">
            <button
              class="rounded-lg border border-red-500 px-4 py-2 text-red-700"
              onClick={stopGame}
              type="button"
            >
              게임 종료
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
