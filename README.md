# 게임 만들기 게임 (gmg)

GameDuck에 올리는 웹게임. 네모가 별을 줍는 것밖에 없는 게임에서 시작하고, 플레이어가 게임 안 **🦴 게임 고치기**에 바꾸고 싶은 것을 글로 보내면 개밥먹기(ondemendev) 워커가 이 저장소를 고쳐서 GameDuck에 다시 배포한다. 게임은 플레이어들의 프롬프트로 자란다.

```
 GameDuck (게임 iframe)            브리지 (Cloudflare Worker)         개밥먹기 서비스
 ┌───────────────────────┐  HTTPS  ┌───────────────────────────┐ 서비스 ┌───────────────────┐
 │ 게임 + 게임 고치기 패널 │ ──────▶ │ 플레이어 확인 → 대신 서명 │ ─────▶ │ 대기열·기록       │
 │ (src/)                │ ◀────── │ (bridge/)                 │ 바인딩 │ 워커가 구현·배포  │
 └───────────────────────┘  상태   └───────────────────────────┘        └─────────┬─────────┘
            ▲                                                                     │
            └──────────────── npm run deploy (gameduck deploy) ◀──────────────────┘
```

| 폴더 | 내용 |
|---|---|
| `src/game/` | 게임. `game.ts` 규칙(순수 함수), `input.ts` 키·터치, `render.ts` 그리기 |
| `src/make/` | 게임 고치기 패널(`panel.ts`)과 브리지 호출(`client.ts`). 브리지 주소가 없으면 연습 모드(가짜 대기열) |
| `src/platform/gameduck.ts` | GameDuck SDK(점수판·플레이 기록·로그인 토큰)를 쓰는 유일한 곳 |
| `shared/protocol.ts` | 게임과 브리지가 주고받는 모양 |
| `bridge/` | 브리지 Worker. 프로젝트 서명 키를 가진 유일한 곳. 운영자 대시보드 입구(`gmg.vamosr.com`)도 여기 |
| `scripts/deploy.mjs` | 배포 입구: origin/main 끝·깨끗한 트리 검사 → 검사·빌드·썸네일(동시에) → `gameduck deploy` |
| `scripts/thumbnail.mjs` | 배포할 빌드를 헤드리스 Chrome 으로 잠깐 플레이해 GameDuck 썸네일을 찍는다(`.deploy/thumbnail.png`). 못 찍으면 저장소의 `thumbnail.png` 로 배포한다 |
| `ondemendev.json` | 개밥먹기 워커 설정(검사·배포 명령, 건드리면 안 되는 것) |
| `gameduck.config.json` | GameDuck 게임 정보(제목·설명·썸네일·`gameId`) |

## 명령

```sh
npm ci
npm run dev          # 연습 모드로 뜬다 (프롬프트는 어디로도 가지 않는다)
npm run typecheck
npm test
npm run build        # dist/
npm run deploy       # GameDuck 배포 (아래 "처음 붙이기"를 마친 뒤)
```

## 플레이어는 누구로 들어가나

- GameDuck에 로그인한 플레이어만 프롬프트를 보낸다. 게임이 플랫폼에서 받은 핸드오프 토큰을 브리지에 보내면, 브리지가 그 토큰을 GameDuck에 제시해 받아들여지는지 확인한 뒤에야 토큰 안의 사용자 id를 믿는다.
- 그 플레이어는 개밥먹기 프로젝트 안에서 `u-<사용자 id>@players.gmg.invalid`라는 지어낸 주소가 된다. 이 주소는 플레이어에게 보이지 않고, 보이는 것은 플레이어가 적은 닉네임뿐이다.
- 브리지 설정(`bridge/wrangler.jsonc`)
  - `PLAYER_MODE`: `direct`(바로 대기열) · `approval`(관리자 승인 뒤) · `off`
  - `GUEST_MODE`: `off` · `approval` — 로그인하지 않은 플레이어. id가 브라우저에 저장한 값일 뿐이라 기본은 꺼 둔다
  - `GAME_ID`: 넣으면 이 게임용으로 발급된 토큰만 받는다
- 한도: 한 사람 24시간에 3건(`DAILY_LIMIT`, 취소한 것은 빼고 센다)·한 주소 한 시간 20건(브리지), 한 사람 대기 5건(개밥먹기). 600자.
- 닉네임이 관계자처럼 보이면(admin, operator, 운영자, 개발자, GM …) 뒤에 `(사칭)`이 붙는다. 대시보드(`gmg.vamosr.com`)에서 보낸 운영자의 요청에는 붙지 않는다.
- 보낸 프롬프트·닉네임·워커의 요약은 모든 플레이어에게 보인다(패널에 안내).

## 게임을 망치려는 프롬프트 막기

| 단계 | 하는 일 |
|---|---|
| 보낼 때(브리지) | 하루 한도, 자동 차단, 차단 목록, 사칭 표시 |
| 만들 때(워커) | `ondemendev.json`의 `forbidden`·`notes`: 조작·버튼을 망가뜨리거나 게임을 못 하게 하는 요청은 거절 |
| 머지 전·배포 전 | `test/guard/` 보호 테스트(기본 조작, 고치기 버튼, 시작하자마자 끝나지 않음)와 `scripts/guard.mjs`(플레이어 요청이 보호 파일을 고쳤으면 멈춤) |

- **자동 차단**: 워커가 악의적이라고 거절하면서 근거 첫머리에 `[악의]`를 붙인 요청이 30일 안에 2번이면, 마지막 거절부터 24시간 동안 보낼 수 없다. 그 뒤로는 1번마다 다시 24시간. 다른 이유의 거절은 세지 않는다. 기록은 개밥먹기에 있는 것을 그때그때 읽으므로 따로 풀 것이 없다.
- **규칙을 사람이 바꿨을 때**: 쉬고 있는 워커 폴더(`<저장소>-od-<n>`)는 옛 `ondemendev.json`을 먼저 읽는다. 푸시한 뒤 각 폴더에서 `git switch --detach origin/main`과 `npm ci`를 한다.
- **사람이 직접 차단**: 커밋 작성자의 `u-<사용자 id>@players.gmg.invalid`에서 id를 찾아 `npx wrangler secret put BLOCKED_PLAYERS -c bridge/wrangler.jsonc`에 쉼표로 이어 넣는다. 바로 적용되고, 넣을 때마다 목록 전체가 바뀐다. 풀려면 뺀 목록을 다시 넣거나 `secret delete`.
- **되돌리기**: 대시보드의 되돌리기로 요청을 보낸다.
- 보호 파일은 사람이 직접 고친다. 배포가 `guard`에서 멈추면 그 파일을 사람이 되돌려 커밋하면 풀린다.

## 프롬프트 관리 대시보드

https://gmg.vamosr.com — Google 계정으로 로그인하면(Firebase) 이 프로젝트의 개밥먹기 대시보드가 그 주소 아래(`/dogfooding/…`)에 열린다: 대기열·진행·기록, 관리자는 순서 변경·취소·강제 수행·승인.

- 브리지 Worker가 함께 맡는다(`bridge/src/dashboard.ts`). 로그인 페이지 → Firebase ID 토큰 검증 → 60초짜리 서명 링크 → 대시보드는 서비스 바인딩으로 그대로 넘긴다.
- 들어올 수 있는 계정: `bridge/wrangler.jsonc`의 `DASHBOARD_DOMAINS`에 있는 도메인의, 이메일이 확인된 Google 계정. 같은 도메인이 개밥먹기 프로젝트 도메인에도 있어야 한다.
- 새 주소에서 로그인하게 하려면 Firebase 콘솔 → Authentication → 설정 → 승인된 도메인에 그 주소를 더한다.

## 처음 붙이기 (사람이 한 번)

1. **개밥먹기에 프로젝트 등록** (dogfooding 저장소에서). 출력되는 서명 키는 한 번만 나온다.
   ```sh
   node kit/admin.mjs project add gmg --name "게임 만들기 게임" --domains players.gmg.invalid \
     --description "GameDuck 웹게임. 플레이어가 프롬프트로 게임 내용을 바꾼다" \
     --repo https://github.com/rsupport-ss/gmg --commit-url 'https://github.com/rsupport-ss/gmg/commit/{sha}' \
     | npx wrangler secret put ONDEMENDEV_SECRET -c <이 저장소>/bridge/wrangler.jsonc
   ```
   운영자용으로 프로젝트 도메인에 회사 도메인을 더하고(`project set gmg --domains players.gmg.invalid,<회사 도메인>`), 관리할 사람을 `admin add gmg <이메일>`로 지정한다.
2. **브리지 배포**: `npm run bridge:deploy`. Cloudflare Access 뒤가 아닌 주소여야 한다(기본 workers.dev).
3. 브리지 주소를 두 곳에 넣고 커밋한다.
   - `.env.production`: `VITE_BRIDGE_URL=https://…`
   - `gameduck.config.json`: `"allowedOrigins": [{ "directive": "connect-src", "source": "https://…" }]`
     (GameDuck은 게임마다 CSP를 걸어서, 선언하지 않은 서버로는 게임이 요청을 보낼 수 없다)
4. **첫 GameDuck 배포**: `gameduck login`(또는 `GAMEDUCK_TOKEN`) 뒤 `GMG_FIRST_DEPLOY=1 npm run deploy`.
   `gameduck.config.json`에 `gameId`가 채워지면 커밋·푸시한다. 같은 값을 `bridge/wrangler.jsonc`의 `GAME_ID`에 넣고 브리지를 다시 배포한다.
5. **워커 PC**: 사용자 환경 변수 `GAMEDUCK_TOKEN_GMG`(배포 스크립트가 직접 찾으므로 Orca 를 다시 띄울 필요 없음)(GameDuck 대시보드 → 설정 → API 키, 권한 deploy), dogfooding `kit/projects.local.json`에 `"gmg": { "repo": "<이 저장소 경로>" }`, 저장소를 Orca에 등록.

그 뒤로는 플레이어의 프롬프트 → 워커가 `ondemand/<id>` 브랜치에 구현 → main에 `--no-ff` 머지·푸시 → `npm run deploy` → 플레이어 화면에 "새 버전이 배포됐어요".

## 알아 둘 것

- GameDuck은 게임을 하위 경로의 샌드박스 iframe으로 띄운다: 자산은 상대 경로(`vite.config.ts`의 `base: "./"`), 팝업·새 창 불가.
- 다시 시작을 `location.reload()`로 만들면 안 된다. 로그인 토큰이 주소의 fragment로 한 번만 오기 때문에 리로드하면 점수가 조용히 안 올라간다.
- 빌드 id는 배포한 커밋이고(`BUILD_ID`), 배포 스크립트가 같은 값을 `Version ID:`로 찍어 개밥먹기에 기록된다. 게임은 가장 최근에 반영된 프롬프트의 버전이 자기와 다르면 새로고침을 권한다.
