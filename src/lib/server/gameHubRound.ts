import * as GameHubBaseModule from "./gameHubBase";
import {
  type InternalRoundState,
  ROUND_END_DELAY_MS,
  ROUND_INTRO_MS,
  ROUND_NEXT_DELAY_MS,
  type SessionRuntime,
} from "./gameHubRuntime";
import { createFakeChoseong, createPartialReveal, extractChoseong } from "../game/hangul";
import { createSeededRng, pickRandom } from "../game/random";
import { getHintsByItemId, getRandomQuizItem } from "./contentRepo";

type RevealStage = "hint1" | "hint2" | "partial";
type RoundResolvedBy = "correct" | "timeout";

interface RevealStageInput {
  data: string;
  roundId: string;
  session: SessionRuntime;
  stage: RevealStage;
}

interface RoundEndedInput {
  resolvedBy: RoundResolvedBy;
  round: InternalRoundState;
  session: SessionRuntime;
  wasCorrect: boolean;
}

interface RoundStateInput {
  itemId: number;
  keyword: string;
  meaning: string;
  mode: SessionRuntime["options"]["mode"];
  prompt: string;
  roundId: string;
  roundNumber: number;
  roundTimeSec: number;
  sampledHints: string[];
}

const createRoundState = (input: RoundStateInput): InternalRoundState => {
  const startedAt = Date.now() + ROUND_INTRO_MS;
  return {
    endsAt: startedAt + input.roundTimeSec * 1_000,
    itemId: input.itemId,
    keyword: input.keyword,
    lastInput: "",
    meaning: input.meaning,
    mode: input.mode,
    prompt: input.prompt,
    resolved: false,
    revealed: {},
    roundId: input.roundId,
    roundNumber: input.roundNumber,
    sampledHints: input.sampledHints,
    startedAt,
  };
};

export abstract class GameHubRound extends GameHubBaseModule.GameHubBase {
  protected startRound(session: SessionRuntime): void {
    if (GameHubRound.shouldEndBeforeStartingRound(session)) {
      this.endGame(session);
      return;
    }

    this.clearAllTimers(session);
    const round = this.prepareRound(session);
    this.applyRoundStart(session, round);
    this.scheduleRoundStages(session, round);
  }

  protected endGame(session: SessionRuntime): void {
    if (session.status === "game_over") {
      return;
    }

    this.clearAllTimers(session);
    session.round = null;
    session.status = "game_over";
    this.touch(session);

    this.emit(session, {
      payload: {
        correctCount: session.correctCount,
        history: session.history,
        totalRounds: session.history.length,
      },
      type: "game.ended",
    });
    this.sendSnapshot(session);
  }

  protected resetSession(session: SessionRuntime): void {
    this.clearAllTimers(session);
    session.correctCount = 0;
    session.currentRound = 0;
    session.history = [];
    session.round = null;
    session.status = "lobby";
    this.touch(session);
    this.sendSnapshot(session);
  }

  protected finishRound(session: SessionRuntime, resolvedBy: RoundResolvedBy): void {
    const round = this.getActiveRoundForFinish(session);
    if (!round) {
      return;
    }

    const wasCorrect = this.applyRoundResult(session, round, resolvedBy);
    this.emitRoundEnded({ resolvedBy, round, session, wasCorrect });
    this.scheduleNextRoundOrGameEnd(session);
  }

  private static shouldEndBeforeStartingRound(session: SessionRuntime): boolean {
    return (
      session.options.rounds.type === "finite" &&
      session.history.length >= session.options.rounds.count
    );
  }

  private prepareRound(session: SessionRuntime): InternalRoundState {
    const nextRoundNumber = session.currentRound + 1;
    const roundId = this.newSessionId();
    const item = getRandomQuizItem(this.db);
    const sampledHints = this.sampleRoundHints(session, item.id, nextRoundNumber);
    const prompt = GameHubRound.buildPrompt(session, item.keyword, roundId);

    return createRoundState({
      itemId: item.id,
      keyword: item.keyword,
      meaning: item.meaning,
      mode: session.options.mode,
      prompt,
      roundId,
      roundNumber: nextRoundNumber,
      roundTimeSec: session.options.roundTimeSec,
      sampledHints,
    });
  }

  private sampleRoundHints(session: SessionRuntime, itemId: number, roundNumber: number): string[] {
    const allHints = getHintsByItemId(this.db, itemId);
    const rngSeed = `${session.id}:${roundNumber}:${Date.now()}`;
    const rng = createSeededRng(rngSeed);
    return pickRandom(allHints, rng, Math.min(2, allHints.length));
  }

  private static buildPrompt(session: SessionRuntime, keyword: string, roundId: string): string {
    return session.options.mode === "choseong"
      ? extractChoseong(keyword)
      : createFakeChoseong(keyword, `${roundId}:${keyword}`);
  }

  private applyRoundStart(session: SessionRuntime, round: InternalRoundState): void {
    session.currentRound = round.roundNumber;
    session.round = round;
    session.status = "in_round";
    this.touch(session);

    this.emit(session, {
      payload: this.toPublicRound(round),
      type: "round.started",
    });
    this.sendSnapshot(session);
  }

  private getActiveRoundForFinish(session: SessionRuntime): InternalRoundState | null {
    const { round } = session;
    if (!round || round.resolved || session.status !== "in_round") {
      return null;
    }

    round.resolved = true;
    this.clearAllTimers(session);
    return round;
  }

  private applyRoundResult(
    session: SessionRuntime,
    round: InternalRoundState,
    resolvedBy: RoundResolvedBy,
  ): boolean {
    const wasCorrect = resolvedBy === "correct";
    if (wasCorrect) {
      session.correctCount += 1;
    }

    session.history.push({
      correctAnswer: round.keyword,
      displayedPrompt: round.prompt,
      isCorrect: wasCorrect,
      meaning: round.meaning,
      mode: round.mode,
      playerAnswer: round.lastInput,
      resolvedBy,
      roundNumber: round.roundNumber,
    });
    session.round = null;
    session.status = "round_result";
    this.touch(session);
    return wasCorrect;
  }

  private emitRoundEnded(input: RoundEndedInput): void {
    this.emit(input.session, {
      payload: {
        correctAnswer: input.round.keyword,
        meaning: input.round.meaning,
        resolvedBy: input.resolvedBy,
        roundId: input.round.roundId,
        wasCorrect: input.wasCorrect,
      },
      type: "round.ended",
    });
    this.sendSnapshot(input.session);
  }

  private scheduleNextRoundOrGameEnd(session: SessionRuntime): void {
    if (GameHubRound.shouldEndBeforeStartingRound(session)) {
      this.schedule(session, ROUND_END_DELAY_MS, (): void => this.endGame(session));
      return;
    }

    this.schedule(session, ROUND_NEXT_DELAY_MS, (): void => this.startRound(session));
  }

  private scheduleRoundStages(session: SessionRuntime, round: InternalRoundState): void {
    const fullRoundMs = session.options.roundTimeSec * 1_000;
    const stageBaseMs = ROUND_INTRO_MS + fullRoundMs;
    const [hint1, hint2] = round.sampledHints;

    if (hint1) {
      this.schedule(session, ROUND_INTRO_MS + fullRoundMs * 0.25, (): void => {
        this.revealStage({
          data: hint1,
          roundId: round.roundId,
          session,
          stage: "hint1",
        });
      });
    }

    if (hint2) {
      this.schedule(session, ROUND_INTRO_MS + fullRoundMs * 0.5, (): void => {
        this.revealStage({
          data: hint2,
          roundId: round.roundId,
          session,
          stage: "hint2",
        });
      });
    }

    this.schedule(session, ROUND_INTRO_MS + fullRoundMs * 0.75, (): void => {
      this.revealStage({
        data: createPartialReveal(round.keyword, round.roundId),
        roundId: round.roundId,
        session,
        stage: "partial",
      });
    });

    this.schedule(session, stageBaseMs, (): void => this.finishRound(session, "timeout"));
  }

  private revealStage(input: RevealStageInput): void {
    const { round } = input.session;
    if (
      !round ||
      round.roundId !== input.roundId ||
      round.resolved ||
      input.session.status !== "in_round"
    ) {
      return;
    }

    round.revealed[input.stage] = input.data;
    this.touch(input.session);

    this.emit(input.session, {
      payload: {
        data: input.data,
        roundId: input.roundId,
        stage: input.stage,
      },
      type: "round.stage",
    });
    this.sendSnapshot(input.session);
  }
}
