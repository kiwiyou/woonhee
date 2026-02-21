# woonhee

서버 권한형(WebSocket) 초성/운자 퀴즈 게임입니다.

## 기술 스택

- SolidStart + TypeScript
- TailwindCSS
- SQLite (`better-sqlite3`)
- WebSocket (`ws`)
- Biome + Oxlint

## 실행

1. 의존성 설치

```bash
pnpm install
```

2. 퀴즈 DB 시드

```bash
pnpm db:seed
```

3. 개발 서버 실행 (웹 + WS 동시 실행)

```bash
pnpm dev
```

- 웹 앱: `http://localhost:3000`
- WS 서버: `ws://localhost:3001/ws`

## 주요 스크립트

```bash
pnpm lint
pnpm test
pnpm build
pnpm start
```

## 프로토콜 개요

- Client -> Server
  - `session.create`, `session.resume`
  - `game.start`, `game.stop`, `game.replay`
  - `answer.submit`, `ping`
- Server -> Client
  - `session.created`, `state.snapshot`
  - `round.started`, `round.stage`, `round.ended`
  - `game.ended`, `error`, `pong`

## 데이터 모델

- `quiz_items`: 정답 키워드 + 의미
- `quiz_hints`: 키워드별 힌트(0..N)

라운드 시작 시 힌트 최대 2개를 샘플링하고, 25%/50%/75% 타이밍에 힌트를 공개합니다.
