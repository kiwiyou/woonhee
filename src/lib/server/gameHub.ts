import {
  MAX_CHAT_INPUT_LENGTH,
  MIN_TOKEN_LENGTH,
  type SessionRuntime,
  optionsSchema,
} from "./gameHubRuntime";
import type { RawData, WebSocket } from "ws";
import { GameHubRound } from "./gameHubRound";
import { verifySessionToken } from "./sessionToken";
import { z } from "zod";

interface SessionCreatePayload {
  options: SessionRuntime["options"];
}

interface SessionResumePayload {
  token: string;
}

const answerSubmitSchema = z.object({
  clientRoundId: z.string().optional(),
  text: z.string().max(MAX_CHAT_INPUT_LENGTH),
});

const pingSchema = z.object({
  ts: z.number(),
});

const sessionCreateSchema = z.object({
  options: optionsSchema,
});

const sessionResumeSchema = z.object({
  token: z.string().min(MIN_TOKEN_LENGTH),
});

export class GameHub extends GameHubRound {
  public handleMessage(socket: WebSocket, rawData: RawData): void {
    const message = this.parseMessage(rawData);
    if (!message) {
      this.emitSocketError(socket, "BAD_MESSAGE", "유효하지 않은 메시지 형식입니다.");
      return;
    }

    switch (message.type) {
      case "session.create":
        this.handleSessionCreate(socket, message.payload);
        return;
      case "session.resume":
        this.handleSessionResume(socket, message.payload);
        return;
      case "game.start":
        this.handleGameStart(socket);
        return;
      case "answer.submit":
        this.handleAnswerSubmit(socket, message.payload);
        return;
      case "game.stop":
        this.handleGameStop(socket);
        return;
      case "game.replay":
        this.handleGameReplay(socket);
        return;
      case "ping":
        this.handlePing(socket, message.payload);
        return;
      default:
        this.emitSocketError(socket, "UNSUPPORTED_MESSAGE", "지원하지 않는 메시지 타입입니다.");
    }
  }

  private handleSessionCreate(socket: WebSocket, payload: unknown): void {
    const parsed = sessionCreateSchema.safeParse(payload);
    if (!parsed.success) {
      this.emitSocketError(socket, "INVALID_OPTIONS", "게임 옵션이 올바르지 않습니다.");
      return;
    }
    this.createSession(socket, parsed.data);
  }

  private handleSessionResume(socket: WebSocket, payload: unknown): void {
    const parsed = sessionResumeSchema.safeParse(payload);
    if (!parsed.success) {
      this.emitSocketError(socket, "INVALID_TOKEN", "세션 토큰이 올바르지 않습니다.");
      return;
    }
    this.resumeSession(socket, parsed.data);
  }

  private handleGameStart(socket: WebSocket): void {
    const session = this.getTouchedSession(socket);
    if (!session) {
      return;
    }

    if (session.status !== "lobby") {
      this.emitInvalidState(session, "현재 상태에서는 게임을 시작할 수 없습니다.");
      return;
    }
    this.startRound(session);
  }

  private handleAnswerSubmit(socket: WebSocket, payload: unknown): void {
    const session = this.getTouchedSession(socket);
    const round = session?.round;
    if (!session || !round || session.status !== "in_round") {
      return;
    }

    const parsed = answerSubmitSchema.safeParse(payload);
    if (!parsed.success || GameHub.isInvalidRoundSubmit(round, parsed.data.clientRoundId)) {
      return;
    }

    round.lastInput = parsed.data.text;
    if (parsed.data.text === round.keyword) {
      this.finishRound(session, "correct");
    }
  }

  private handleGameStop(socket: WebSocket): void {
    const session = this.getTouchedSession(socket);
    if (!session) {
      return;
    }

    if (session.status === "lobby") {
      this.emit(session, {
        payload: {
          code: "NOT_STARTED",
          message: "시작된 게임이 없습니다.",
        },
        type: "error",
      });
      return;
    }
    this.endGame(session);
  }

  private handleGameReplay(socket: WebSocket): void {
    const session = this.getTouchedSession(socket);
    if (!session) {
      return;
    }

    if (session.status !== "game_over") {
      this.emitInvalidState(session, "게임 종료 후에만 다시 시작할 수 있습니다.");
      return;
    }
    this.resetSession(session);
    this.startRound(session);
  }

  private handlePing(socket: WebSocket, payload: unknown): void {
    const parsed = pingSchema.safeParse(payload);
    if (!parsed.success) {
      return;
    }
    this.emitRaw(socket, {
      payload: {
        ts: parsed.data.ts,
      },
      type: "pong",
    });
  }

  private getTouchedSession(socket: WebSocket): SessionRuntime | null {
    const session = this.getSessionBySocket(socket);
    if (!session) {
      return null;
    }

    this.touch(session);
    return session;
  }

  private static isInvalidRoundSubmit(
    round: SessionRuntime["round"],
    clientRoundId?: string,
  ): boolean {
    if (!round) {
      return true;
    }

    if (clientRoundId && clientRoundId !== round.roundId) {
      return true;
    }

    return Date.now() < round.startedAt;
  }

  private emitInvalidState(session: SessionRuntime, message: string): void {
    this.emit(session, {
      payload: {
        code: "INVALID_STATE",
        message,
      },
      type: "error",
    });
  }

  private emitSessionCreated(session: SessionRuntime): void {
    this.emit(session, {
      payload: {
        options: session.options,
        sessionId: session.id,
        token: session.token,
      },
      type: "session.created",
    });
  }

  private emitSocketError(socket: WebSocket, code: string, message: string): void {
    this.emitRaw(socket, {
      payload: {
        code,
        message,
      },
      type: "error",
    });
  }

  private createSession(socket: WebSocket, payload: SessionCreatePayload): void {
    const sessionId = this.newSessionId();
    const now = Date.now();
    const session: SessionRuntime = {
      correctCount: 0,
      createdAt: now,
      currentRound: 0,
      history: [],
      id: sessionId,
      lastActiveAt: now,
      options: payload.options,
      round: null,
      socket: null,
      status: "lobby",
      timers: new Set(),
      token: this.newSessionToken(sessionId),
    };

    this.sessions.set(session.id, session);
    this.attachSocket(session, socket);
    this.emitSessionCreated(session);
    this.sendSnapshot(session);
  }

  private resumeSession(socket: WebSocket, payload: SessionResumePayload): void {
    const session = this.resolveSessionFromToken(socket, payload.token);
    if (!session) {
      return;
    }

    session.token = this.newSessionToken(session.id);
    session.lastActiveAt = Date.now();
    this.attachSocket(session, socket);
    this.emitSessionCreated(session);
    this.sendSnapshot(session);
  }

  private resolveSessionFromToken(socket: WebSocket, token: string): SessionRuntime | null {
    const tokenPayload = verifySessionToken(token);
    if (!tokenPayload) {
      this.emitSocketError(
        socket,
        "SESSION_EXPIRED",
        "세션이 만료되었거나 토큰이 유효하지 않습니다.",
      );
      return null;
    }

    const session = this.sessions.get(tokenPayload.sid);
    if (!session) {
      this.emitSocketError(socket, "SESSION_NOT_FOUND", "세션을 찾을 수 없습니다.");
      return null;
    }

    return session;
  }
}
