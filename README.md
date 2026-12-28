# 블로킹 노트

무대 위의 동선(블로킹)을 **그림 그리듯 그려서** 대사와 함께 기록하고, 재생해서 다시 보는 웹 앱입니다.

## 왜 만들었나

배우로 연습할 때 대본 여백에 동선을 적었는데, 며칠 뒤에는 알아보지 못했습니다. "상수 1번 → 하수 4번"이라고만 적으면 곧게 갔는지 돌아갔는지도 알 수 없었습니다.

그래서 걸어간 길을 그대로 그리고, 어느 대사에서 움직였는지 함께 남기는 앱을 만들었습니다. 가장 중요하게 본 기준은 **동선 하나를 적는 것이 편한가**입니다.

## 할 수 있는 것

- 공연 목록 관리: 공연마다 제목, 무대 크기, 연출·음악감독 같은 함께하는 사람 적기
- 공연 안을 1장, 2장으로 나누고, 장마다 시작 자리와 대도구 정하기
- 점을 잡고 걸어간 길 그리기, 클릭으로 곧게 가기
- **음악 넣기**: 장에 음악 파일을 여러 개 넣으면 재생할 때 함께 나오고, 막대가 음악의 그 순간에 고정됨 (댄서용)
- 음악과 함께 울리는 **메트로놈**, 0.5배부터 4배까지 빠르기를 바꾸는 재생
- 음악의 양 끝을 다듬고, 둘로 나누고, 전주·1절·후렴 같은 **구간 이름표** 붙이기
- **대본 넣기**: PDF 파일을 고르거나 글을 붙여넣으면 이름과 대사, 지문, 음향·조명을 저절로 나누고, 대사 줄을 눌러 그 대사에서 움직이는 길 그리기
- **흐름 막대**로 순서 보기: 여러 명이 동시에 움직이고 말하게 겹치기, 끌어서 순서를 바꾸거나 멈춰 있는 시간 두기
- **백스테이지와 윙**: 등장 전에 기다리는 자리, 무대 뒤로 돌아가는 길, 빼 둔 대도구까지 함께 적기
- **세트 그리기**: 네모, 원, 직접 그린 모양의 대도구를 실제 크기(미터)로 놓고, 크기와 방향을 바꾸고, 장면 중간에 움직이기. Shift를 누른 채 누르면 배역과 함께 골라져 같이 움직이기
- 여러 명을 네모로 골라 함께 움직이기, 그룹으로 묶어 막대 하나로 대형째 움직이기
- "앙상블 10명"처럼 적어 한 번에 넣기
- 칸 크기(0.5~3m)를 고르는 격자와 숫자, 가로·세로 자, 무대 확대·축소
- **무대만 보기**: 전체 화면에 무대만 남겨서 발표하듯 재생하고 넘기기
- 버튼에 마우스를 올리면 이름과 단축키가 나옴
- 재생, 되돌리기(⌘Z), 막대, 대도구, 배역 지우기(Delete), 선택 취소(Esc), 재생과 멈춤(스페이스), 하나씩 넘기기(←, →), 고른 막대 옮기기(Shift+←, →), 시작 자리 옮기기(⌘나 Ctrl을 누른 채 점 끌기), 여러 막대 함께 잡기(Shift+끌기, 대본에서는 Shift+클릭, 떨어진 줄은 ⌘나 Ctrl+클릭), 음악을 "지금"에서 둘로 나누기(가위 버튼이나 S)
- 화면 모드 세 가지: 흰 종이에 형광펜을 칠한 "대본", 붉은 막과 객석의 "극장", 까만 "다크". 무대 앞에는 객석이 보임
- **구글 로그인과 자동 저장**: 브라우저에 먼저 저장하고 서버에 저절로 올려서, 다른 컴퓨터에서 이어서 고치기. 양쪽에서 따로 고치면 둘 다 남김. 음악도 저절로 올라가서 다른 컴퓨터에서 그대로 들림(한 곡 50MB, 한 계정 1GB까지)
- 공연을 파일로 **내보내고 불러오기**: 팀원에게 보내거나 따로 보관하기 (음악 소리는 들어 있지 않습니다)

## 실행 방법

### 앱 쓰기

Docker만 있으면 됩니다. `server/.env.example`을 `server/.env`로 복사해 비밀번호와 구글 client id를 적은 뒤 켭니다. 앱과 MySQL이 함께 켜집니다.

```bash
docker compose -f server/compose.yaml up -d --build
```

브라우저에서 http://localhost:8000 을 엽니다. 끄는 명령은 아래입니다. 공연은 볼륨 `blocking-note_db-data`에, 음악 파일은 `blocking-note_music-data`에 남습니다. 볼륨을 지우면 그 안의 것이 모두 지워집니다. 백업할 때는 둘 다 해야 합니다.

```bash
docker compose -f server/compose.yaml down
```

VS Code에서는 `server/compose.yaml`을 오른쪽 클릭해 Compose Up과 Compose Down을 누르면 됩니다. 코드를 고쳤으면 이미지를 다시 만들어야 바뀐 것이 나옵니다(위의 `--build`).

### 고치면서 바로 보기

Node.js 24와 [uv](https://docs.astral.sh/uv/)가 필요합니다. MySQL만 켜고, 서버와 화면은 따로 켭니다. 서버가 같은 8000번을 쓰므로 Docker의 앱은 끕니다.

```bash
docker compose -f server/compose.yaml stop app
```

```bash
docker compose -f server/compose.yaml up -d --wait db
```

```bash
cd server && uv run --env-file .env uvicorn app.main:create_app --factory --reload --reload-dir app --port 8000
```

```bash
npm install
```

```bash
npm run dev
```

브라우저에서 http://localhost:5173 을 엽니다. 주소가 다르면 브라우저가 저장소를 따로 둡니다(`localhost`와 `127.0.0.1`, 5173과 8000). 같은 계정으로 로그인하면 공연과 음악을 서버에서 받아 옵니다.

테스트는 화면과 서버를 따로 돌립니다. 서버 테스트에는 MySQL이 켜져 있어야 합니다.

```bash
npm test
```

```bash
cd server && uv run pytest
```

## 만든 방법

화면은 React, Vite, SVG, Vitest, 서버는 FastAPI, MySQL, Docker를 썼습니다. 대본 PDF는 pdf.js로 브라우저 안에서만 읽습니다. 끌기와 재생은 라이브러리 없이 브라우저 기본 기능(포인터 이벤트, `requestAnimationFrame`)으로 만들었습니다.

- **계산과 화면을 나눴습니다.** `src/model/`은 화면을 모르는 함수만 모아 테스트하기 쉽습니다.
- **출발 자리를 저장하지 않습니다.** 앞 이동의 도착 자리에서 찾아내므로, 가운데 이동을 지우거나 순서를 바꿔도 길이 이어집니다.
- **모든 수정이 한 곳을 지납니다.** 그래서 어떤 동작이든 되돌리고 저장할 수 있습니다.

| 위치 | 맡는 일 |
|---|---|
| `src/pages/` | 로그인과 그 앞의 극장 막(`Theater.jsx`), 공연 목록과 무대 미리보기(`ShowPreview.jsx`), 공연 화면, 공연 정보. 열어 둔 공연(`useEditor.js`), 저장(`useShows.js`), 서버와 주고받기(`useSync.js`), 지금 누구인지(`useUser.js`), 단축키(`useShortcuts.js`) |
| `src/stage/` | 무대, 대도구, 말풍선, 자. 그린 길을 이동 막대로 바꾸기(`createDraw.js`), 대도구에 하는 일(`createPieceActions.js`) |
| `src/flow/` | 아래의 막대 칸, 노래 막대(`SongBar.jsx`), 막대 끌기(`useBarDrag.js`), 대사 칸, 재생(`usePlayback.js`, 시간을 세는 `startPlaying.js`) |
| `src/script/` | 대본 칸, 대본 넣기, PDF 읽기 |
| `src/music/` | 음악 창, 파형, 음악 파일 보관(`musicStore.js`), 소리 틀기(`useMusic.js`), 음악 막대에 하는 일(`createSongActions.js`) |
| `src/cast/` | 배역 줄, 배역 넣기, 그룹 구성원 |
| `src/common/` | 버튼, 창, 이름 칸처럼 여러 곳에서 함께 쓰는 것 |
| `src/model/` | 화면을 모르는 계산 규칙. 위의 폴더와 같은 이름으로 묶었다 |
| `src/model/stage/` | 무대 `stage.js`, 길 `path.js`, 어떤 순간의 자리 `act.js`, 대도구 `piece.js`, 확대 `camera.js`, 말풍선 `bubble.js`, 객석 `seats.js` |
| `src/model/flow/` | 막대 `flow.js`, 지문과 음향 `notes.js`, 재생을 따라가기 `follow.js`, 칸의 크기 `panel.js` |
| `src/model/music/` | 노래 막대 `songs.js`, 시간 `music.js`, 메트로놈 `metronome.js`, 파형 `wave.js` |
| `src/model/script/` | 대본 나누기 `script.js`, PDF의 글자 `pdfText.js` |
| `src/model/show/` | 공연 `show.js`, 저장 `storage.js`, 여러 탭 `shows.js`, 내보내기 `showFile.js`, 서버와 맞추기 `sync.js`, 계정별 저장 `account.js`, 되돌리기 `history.js`, 보던 곳 `view.js` |
| `src/model/common/` | 자판 `keys.js`, 설정 `settings.js`, 화면 모드 `theme.js` |
| `src/model/tests/` | 계산 규칙의 테스트 |
| `src/styles.css` | 색과 모양 |
| `server/app/` | 서버. 로그인 `login.py`, 공연 저장 `shows.py`, 표 `db.py`, 설정 `settings.py`, 모두 모으기 `main.py` |
| `Dockerfile`, `server/compose.yaml` | 앱의 이미지 만들기, 앱과 MySQL 함께 켜기 |
| `docs/` | 설계 문서와 계획서 |

## 써 보고 바꾼 것

처음에는 동선을 번호가 붙은 줄 목록으로 적었습니다. 직접 써 보니 여러 배역을 동시에 움직이거나 순서를 주는 일이 복잡했습니다. 그래서 순서를 한눈에 보고 끌어서 바꿀 수 있는 흐름 막대로 바꾸고, "나"를 기준으로 보던 화면을 무대 전체를 보는 연출의 시점으로 바꿨습니다.

## 다음 단계

1. 메모를 동선으로 바꾸는 AI 기능("나무 뒤에서 의자로" → 길)
