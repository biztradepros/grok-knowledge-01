# 설치·로그인 점검표 (Windows)

맥은 명령이 다르다. 이 표를 그대로 따라 하지 않는다.

## 1. 설치

세 도구 모두 공식 설치 페이지에서 Windows 명령을 복사해 PowerShell 에 붙여 넣는다.
다른 블로그나 영상의 명령을 쓰지 않는다. 도구 이름이 이미 바뀐 경우가 있다.

- [ ] 클로드 코드 — Anthropic 공식 설치 안내 (앱의 Code 탭으로 써도 순서는 같다)
- [ ] 코덱스 — OpenAI 공식 Codex CLI 안내
- [ ] 안티그래비티 CLI — antigravity.google 공식 CLI 문서

## 2. 설치 확인

```powershell
claude --version
codex --version
agy --version
```

- [ ] 세 줄 모두 버전 숫자가 나온다.

## 3. 공식 로그인 — 반드시 한 번씩 직접

- [ ] `codex` 를 직접 실행해 ChatGPT 계정으로 로그인했다.
- [ ] `agy` 를 직접 실행해 Google 계정으로 로그인했다.

위원장이 증인을 부를 때는 화면 없이 조용히 실행된다. 로그인이 안 돼 있으면 인증 오류만 남기고 끝난다.
로그인 토큰을 꺼내 다른 앱에 붙이지 않는다.

## 4. 청문회장 만들기

```powershell
New-Item -ItemType Directory -Force C:\ai-demo\ai-dreamteam\source, C:\ai-demo\ai-dreamteam\drafts, C:\ai-demo\ai-dreamteam\hearing\witness, C:\ai-demo\ai-dreamteam\hearing\ledger
```

- [ ] `kits/ai-hearing/CLAUDE.md` 를 `C:\ai-demo\ai-dreamteam\CLAUDE.md` 로 복사했다.
- [ ] 이 폴더에 비밀번호, 키 파일, 고객 정보가 없다.
- [ ] 클로드 코드를 이 폴더에서 열었다. 수동 승인(매뉴얼) 모드로 시작했다.

## 5. 첫 시험

- [ ] `PROMPTS.md` 1번(연결)을 붙여 넣고 두 증인의 자기소개를 받았다.
- [ ] `PROMPTS.md` 2번(검수)으로 내가 이미 쓴 글 하나를 검수받았다.

## 6. 한글이 깨질 때

증인이 파일을 읽다 한글이 깨지면 파일을 UTF-8 로 저장했는지 먼저 본다.
PowerShell 출력이 깨지면 실행 전에 `[Console]::OutputEncoding = [Text.Encoding]::UTF8` 을 한 번 실행한다.
