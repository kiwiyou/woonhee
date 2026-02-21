export type GameMode = "choseong" | "woonja";

export type RoundsOption =
  | {
      type: "finite";
      count: number;
    }
  | {
      type: "infinite";
    };

export interface GameOptions {
  mode: GameMode;
  rounds: RoundsOption;
  roundTimeSec: number;
}

export type SessionStatus = "lobby" | "in_round" | "round_result" | "game_over";

export interface RoundPublicState {
  roundId: string;
  roundNumber: number;
  prompt: string;
  startedAt: number;
  endsAt: number;
  revealed: {
    hint1?: string;
    hint2?: string;
    partial?: string;
  };
}

export interface RoundHistoryEntry {
  roundNumber: number;
  mode: GameMode;
  displayedPrompt: string;
  playerAnswer: string;
  correctAnswer: string;
  meaning: string;
  isCorrect: boolean;
  resolvedBy: "correct" | "timeout";
}

export interface PublicSessionState {
  sessionId: string;
  options: GameOptions;
  status: SessionStatus;
  currentRound: number;
  correctCount: number;
  totalPlayed: number;
  history: RoundHistoryEntry[];
  round?: RoundPublicState;
}

export type WsClientMessage =
  | {
      type: "session.create";
      payload: {
        options: GameOptions;
      };
    }
  | {
      type: "session.resume";
      payload: {
        token: string;
      };
    }
  | {
      type: "game.start";
    }
  | {
      type: "answer.submit";
      payload: {
        text: string;
        clientRoundId?: string;
      };
    }
  | {
      type: "game.stop";
    }
  | {
      type: "game.replay";
      payload: {
        sameOptions: true;
      };
    }
  | {
      type: "ping";
      payload: {
        ts: number;
      };
    };

export type WsServerMessage =
  | {
      type: "session.created";
      payload: {
        sessionId: string;
        token: string;
        options: GameOptions;
      };
    }
  | {
      type: "state.snapshot";
      payload: PublicSessionState;
    }
  | {
      type: "round.started";
      payload: RoundPublicState;
    }
  | {
      type: "round.stage";
      payload: {
        roundId: string;
        stage: "hint1" | "hint2" | "partial";
        data: string;
      };
    }
  | {
      type: "round.ended";
      payload: {
        roundId: string;
        wasCorrect: boolean;
        correctAnswer: string;
        meaning: string;
        resolvedBy: "correct" | "timeout";
      };
    }
  | {
      type: "game.ended";
      payload: {
        correctCount: number;
        totalRounds: number;
        history: RoundHistoryEntry[];
      };
    }
  | {
      type: "error";
      payload: {
        code: string;
        message: string;
      };
    }
  | {
      type: "pong";
      payload: {
        ts: number;
      };
    };
