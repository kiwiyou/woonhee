# 운희韻戱 (woonhee)

서버 권한형(WebSocket) 실시간 한국어 단어 퀴즈 게임입니다.

## 핵심 기능

- 모드 2종
  - `초성퀴즈`: 정답을 초성으로만 표시
  - `운자퀴즈`: 음절은 유지하고 초성만 섞어서 표시 (예: `별다방` -> `결사장`)
- 문제/힌트 데이터는 모드 간 공용
- 힌트는 문항별 0..N개 저장 가능, 라운드 시작 시 최대 2개 샘플링
- 라운드 진행
  - 프롬프트 영역에 라운드 시작 안내 표시 후 실제 라운드 시작
  - 시간은 상단 타임바와 텍스트(`10.0초`)로 표시
  - 힌트 공개 시점: 25%, 50%, 75%(부분 글자 공개)
- 라운드 종료 시 별도 화면 전환 없이 프롬프트에 정답/결과를 표시
- 게임 종료 시 총점과 라운드 히스토리 제공, 같은 옵션으로 재시작 가능

## 기술 스택

- SolidStart + TypeScript
- Tailwind CSS
- SQLite (`better-sqlite3`)
- WebSocket (`ws`)
- Zod v4
- Biome + Oxlint

## 요구 사항

- Node.js `>= 25`
- pnpm

## 빠른 시작

1. 의존성 설치

```bash
pnpm install
```

2. DB 시드 입력

```bash
pnpm db:seed
```

3. 개발 서버 실행 (웹 + WS 동시 실행)

```bash
pnpm dev
```

- 웹 앱: `http://localhost:3000`
- WS 서버: `ws://localhost:3001/ws`

## 스크립트

```bash
pnpm dev         # app + ws 개발 서버
pnpm build       # 프로덕션 빌드
pnpm start       # app + ws 실행
pnpm db:seed     # SQLite 시드
pnpm format:check # biome 포맷 검사
pnpm lint        # oxlint
pnpm lint:oxlint
pnpm format
pnpm test
```

## 환경 변수

- `VITE_WS_URL`: 웹 클라이언트가 접속할 WS URL (기본: 현재 호스트 기준 `:3001/ws`)
- `WOONHEE_WS_HOST`: WS 서버 바인딩 호스트 (기본: `0.0.0.0`)
- `WOONHEE_WS_PORT`: WS 서버 포트 (기본: `3001`)
- `WOONHEE_WS_PATH`: WS 경로 (기본: `/ws`)
- `WOONHEE_DB_PATH`: SQLite DB 파일 경로 (기본: `data/woonhee.db`)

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
- `quiz_hints`: 문항별 힌트 텍스트(0..N)

## 로드맵

- [ ] 키워드 주제(토픽) 시스템
  - 게임 시작 전 사용할 토픽을 선택할 수 있도록 지원
  - 게임 화면에서 현재 활성화된 토픽을 확인할 수 있도록 표시
- [ ] 사운드 이펙트
  - 라운드 시작/정답/오답/시간 종료 등 주요 이벤트에 효과음 추가
- [ ] 정답률 기반 난이도 지표
  - 문항별 정답률을 난이도 인디케이터로 표시
  - 정답률 구간으로 문제 필터링(쉬움/보통/어려움 등) 지원
- [ ] 멀티플레이어 지원
  - 동시 접속 플레이, 실시간 점수 보드, 라운드 동기화 확장
