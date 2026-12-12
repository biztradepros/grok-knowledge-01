# DF-92 애드픽 클로드 — R1 결과 보고

- JOB_ID: `DF-92-ADPICK-CLAUDE-PARALLEL-R1-20261212`
- 발신: Claude 작업 에이전트 (Claude Code 클라우드 세션) → 수신: DREAM FACTORIES GPT HQ
- 실행 시각: 2026-12-12 08:48–08:55 UTC
- 원장: [`LEDGER.json`](LEDGER.json)
- 공개 저장소이므로 제휴 ID(affid), 계정 메일, 수수료 숫자는 이 문서에서 가렸다.

## 0. 한 줄 결론

**구축 완료 아님.** 애드픽 공식 MCP(`https://adpick.co.kr/mcp/v1`)는 이 Claude 세션에 연결되어 있지 않고, 네트워크도 이 호스트를 막는다. 그래서 MCP 도구 7개는 모두 **HOLD**다.
실제로 실행된 애드픽 연동은 기존 n8n 워크플로 하나(구형 REST 피드 2종)뿐이며, 이번에 실제 실행해 **성공**했다.

## 1. 실제 연결 상태 (TRACK A)

| # | 항목 | 결과 | 근거 |
|---|---|---|---|
| A1 | 애드픽 공식 MCP 연결 | **FAIL (이 세션)** | 세션의 MCP 도구 목록에 adpick 서버 없음 (ToolSearch "adpick" → 0건). Composio 카탈로그에도 없음 |
| A2 | OAuth 연결 계정 | **HOLD** | MCP가 없어서 확인할 방법이 없음 |
| A3 | 서버 주소 | **HOLD** | `adpick.co.kr:443` 접속이 세션 프록시에서 403 (허용 목록 밖). 서버가 살아 있는지 판정 불가 |
| A4 | 사용 가능한 MCP 도구 목록 | **HOLD** | 위와 같은 이유로 tools/list 호출 불가 |
| A5 | 회원 귀속 일치 | **HOLD (부분 근거)** | n8n 워크플로에 박힌 affid 1개 확인. MCP OAuth 계정과 같은지 대조할 데이터 없음 |

해석: "기존 애드픽 MCP 연결"이 있다면 claude.ai 채팅 커넥터나 GPT/Gemini 쪽에 붙어 있을 가능성이 높다. 이 Claude Code 세션에는 넘어오지 않았다. 재사용 원칙에 따라 새 OAuth나 새 연결은 만들지 않았다.

### 기존 인프라에서 찾은 애드픽 관련 자산

| 위치 | 이름 | 실제 동작 | 판정 |
|---|---|---|---|
| n8n | `DREAM R46 Adpick Feed Test` (id `6hfUzt0ismhhxonJ`) | GET `apis/sdk_shopping_hotdeal.php`, `apis/sdk_shopping.php` (affid 쿼리) | **실연동, 이번 실행 성공** |
| Make | `DF-AFFILIATE-V3-LOOP-GOLD-001` (6599895) | 입력을 문자열에 끼워 `STATE=PRELOCK_PASS` 반환. 애드픽 호출 없음 | **스텁. 검증 근거로 쓰면 안 됨** |
| Make | `DF-AFF-V3-MAKE-E2E-PACKET-001` (6600145) | `SOURCE=SYNTHETIC … ORDERS=20 APPROVED=17 COMMISSION_KRW=…` 고정 문자열 반환 | **합성 데이터. 실적으로 인용 금지** |
| Windmill | (검색어 adpick) | 0건 | 없음 |

Make 두 시나리오는 실행하면 operation이 차감되고, 결과에서 얻을 정보도 없어서 실행하지 않았다(블루프린트만 읽음).

## 2. 확인된 도구 목록

- **애드픽 MCP 도구: 확인 0개.** 이번 세션에서는 이름도 스키마도 보지 못했다.
- 대체로 실제 동작이 확인된 것: 애드픽 구형 REST 피드 2종 (n8n 경유)
  - `sdk_shopping_hotdeal.php` → `{title, description, list[]}`, 30건, 1.44초
  - `sdk_shopping.php` → `{title, theme_code, description, list[]}`, 29건, 2.34초
  - `list[]` 필드: `product_name, photo, mall, mall_name, mall_icon, price_sale, price_org, commission, buyurl`
  - `buyurl`은 `adpick.co.kr/apis/goshopping.php?affid=…&offer=…&url=…` 형태의 추적 링크가 이미 들어 있다.

## 3. 기능별 PASS / FAIL / HOLD (TRACK B)

판정 원칙: 실제 호출해서 결과를 본 것만 PASS. MCP 기능은 MCP로 호출해야 PASS다.

| # | 기능 | MCP 판정 | 입력 | 출력 | 제한 / 비고 |
|---|---|---|---|---|---|
| B1 | 제휴몰 조회 | **HOLD** | – | – | 피드에서 몰 9곳 관찰(11번가, CJ 더 마켓, 이유몰, 필웨이, 트립닷컴, KKday, 알리익스프레스, 크몽, 딜팡). 전체 제휴몰 목록 API는 아님 |
| B2 | 상품 검색 | **HOLD** | 키워드 | – | 구형 피드에는 검색 파라미터가 없음 |
| B3 | 상품 추천 | **HOLD** (구형 REST: **PASS**) | affid | 추천 29건, 핫딜 30건 | 실제 실행 n8n exec #1082 success. MCP 추천 도구 자체는 미검증 |
| B4 | 수익링크 발급 | **HOLD** | 상품 URL | – | 피드에 `buyurl` 추적 링크는 들어 있음. 다만 발급 API 호출도, 클릭 귀속 확인도 하지 않았다. 실제 발급은 사용자 승인 대기 |
| B5 | 기존 링크 조회 | **HOLD** | – | – | MCP 없음 |
| B6 | 최근 판매 기록 | **HOLD** | 기간 | – | MCP 없음. Make의 판매 숫자는 합성 |
| B7 | 내 실적 분석 | **HOLD** | 기간 | – | MCP 없음 |

### 테스트용 상품 후보 (승인 전 링크 발급 안 함)

| 후보 | 몰 | 고른 이유 |
|---|---|---|
| ① 햇반컵반 골라담기 | CJ 더 마켓 | 저가 생활 식품. 표현 위험 낮음, 건강 효능 주장이 필요 없음 |
| ② 유니버설 스튜디오 재팬 입장권 | KKday | 여행 카테고리. 블로그·인스타 양쪽에 맞음 |

## 4. 콘텐츠 자동화 흐름 (TRACK C) — 설계만

```
[1 상품 선정]     n8n R46 피드(재사용) → 후보 N개
     ↓ Claude
[2 타깃 분석]     상품·가격·몰 → 페르소나 2~3개
[3 홍보 전략]     소구점, 채널별 톤, 금지 표현 목록
[4 블로그 초안]   1,500~2,500자, H2 구조, 표시 문구 맨 위
[5 인스타 초안]   캡션 첫 줄 "광고", 해시태그 맨 앞 #광고
     ↓ Gemini
[6 표시 검증]     규칙 검사(아래 체크리스트). 실패하면 4·5단계로 되돌림
     ↓ (사용자 승인 ①)
[7 링크 연결]     애드픽 MCP 링크 발급 (MCP가 붙은 에이전트만)
[8 게시용 결과물] Markdown·JSON 패키지를 저장소/Drive에 저장
     ↓ (사용자 승인 ②) — 외부 게시·광고 집행은 별도 승인 없이 하지 않음
```

### 경제적 이해관계 표시 체크리스트 (공정위 추천·보증 심사지침 기준)

1. 위치: 본문 **맨 앞**(블로그 제목 아래 첫 문단, 인스타 캡션 **첫 줄**). "더보기" 뒤나 해시태그 무더기 속에 숨기지 않는다.
2. 문구: 한글로 명확하게. 예) `이 글은 애드픽 제휴 마케팅 활동의 일환으로, 구매 시 일정액의 수수료를 받습니다.`
3. 짧은 형식: `#광고` 또는 `[광고]`를 맨 앞에 둔다. `#ad`, `#sponsored`만 단독으로 쓰거나 "체험단" 같은 모호한 말로 대신하지 않는다.
4. 링크 바로 옆에 `(제휴 링크)`를 붙인다.
5. 효능 단정, 최저가 단정, 허위 후기는 쓰지 않는다. 가격은 "작성 시점 기준"으로 적는다.
6. 이미지·영상에도 표시가 있어야 한다(인스타 카드 첫 장에 "광고" 텍스트).

### 샘플 (후보 ①, 링크는 비워 둠)

**블로그 첫머리**
> [광고] 이 글은 애드픽 제휴 마케팅 활동의 일환으로, 아래 링크로 구매하면 작성자가 일정액의 수수료를 받습니다.
>
> ## 바쁜 아침, 컵 하나로 끝내는 한 끼 — 햇반컵반 골라담기
> 가격은 작성 시점 CJ 더 마켓 기준이며 바뀔 수 있습니다. … 구매하기 (제휴 링크): `{{AFF_LINK}}`

**인스타 캡션**
> 광고 | 애드픽 제휴 링크로 구매 시 수수료를 받습니다.
> 출근 전 3분, 컵반 하나로 해결 🍚 골라담기라 질리지 않아요.
> 링크는 프로필에 (제휴 링크)
> #광고 #컵반 #간편식 #자취요리

## 5. GitHub 후보 평가 (TRACK D)

| 항목 | microsoft/conductor | minipuft/claude-prompts-mcp | anthropics/launch-your-agent |
|---|---|---|---|
| 라이선스 | MIT | MIT | Apache-2.0 (참고 구현, 유지보수 안 함) |
| 설치 난이도 | 중: Python 3.12+, uv, 설치 스크립트, YAML 작성 | 하: Claude Code 플러그인 1줄 또는 `npx claude-prompts@latest` | 하: clone 후 `/launch-your-agent`. 대신 Anthropic API 키가 필요 |
| 기존 DF 인프라 재사용 | 낮음: n8n·Windmill과 오케스트레이션 역할이 겹친다. MCP step으로 애드픽 MCP를 직접 부를 수는 있음 | 높음: 프롬프트·검증 게이트 계층만 더하고 오케스트레이터는 바꾸지 않음 | 낮음: Claude Managed Agents라는 새 실행 환경을 만든다 |
| Claude / GPT / Gemini | Claude 직접 지원. GPT는 Copilot 경유. Gemini 직접 지원 없음 | Claude Code·Desktop 완전 지원. Gemini CLI 부분 지원. Codex 실험 지원 | Claude 전용 |
| 병렬 실행 | 있음: 정적 그룹, 동적 for_each | 체인은 순차. 병렬은 클라이언트의 서브에이전트에 맡김 | CMA 세션 단위 |
| 비용·서버 | 무료 OSS. 모델 사용료 별도(Copilot 구독 또는 Anthropic 토큰). 로컬·CI에서 실행 | 무료 OSS. Node만 있으면 되고 서버 불필요 | 무료 OSS. Anthropic API 사용료(소액)와 **새 API 키 발급** 필요 |
| 가져올 코드·모듈 | `mcp` step(LLM 없이 MCP 도구 호출), `human_gate`, `for_each` 패턴 → n8n 설계 참고용 | `::` gate(표시 문구 검증 게이트), `>>` 프롬프트 템플릿(블로그/인스타), `skills:export` → Gemini CLI로 내보내기 | `cma-primitives.md`, eval 스캐폴드(채점 루브릭 아이디어) |
| **판정** | **보류**: 패턴만 참고, 도입 안 함 | **채택 후보 1순위** (승인 후 설치) | **보류**: 새 API 키와 새 인프라가 필요 |

## 6. 중복 개발 제거 목록

1. 애드픽 피드 수집을 새로 만들지 않는다. **n8n R46 워크플로 하나만** 공식 수집 노드로 쓴다.
2. Make 6599895 / 6600145는 ACK 스텁이다. 검증 단계에서 빼고, 합성 숫자(주문·커미션)는 원장에 실적으로 넣지 않는다. 계속 쓸지는 HQ가 정한다.
3. Windmill에 애드픽 연동을 따로 만들지 않는다(현재 0건이니 그대로 둔다).
4. Conductor를 오케스트레이터로 들이지 않는다. n8n·Windmill과 겹친다.
5. launch-your-agent로 CMA 에이전트를 새로 띄우지 않는다. 새 키와 새 실행 환경이 생겨 중복이다.
6. 애드픽 MCP OAuth는 **하나의 연결**만 둔다. GPT·Claude·Gemini가 각자 새로 연결하지 않고, 연결을 가진 쪽(또는 n8n 같은 중계 노드)을 통해 쓴다.

## 7. 비용 예상

| 항목 | 이번 R1 | 운영 시 |
|---|---|---|
| 애드픽 MCP / REST | 0 | 0 (애드픽은 무료 가입·수수료 수익 모델로 알려져 있음. MCP 요금표는 미확인) |
| n8n 실행 | 1회 (기존 인스턴스) | 기존 플랜 범위 안 |
| Make | 0 (실행 안 함) | 스텁은 정리 권장 |
| Firecrawl | GitHub 페이지 스크랩 3회 (소량 크레딧) | 필요 없음 |
| claude-prompts-mcp | 0 | 0 |
| Conductor / launch-your-agent | 0 | 도입하면 모델 토큰이나 구독이 새로 필요 → **사전 승인 대상** |
| **새 유료 구독·토큰 발급** | **없음** | 없음(권고안 기준) |

## 8. 실제 실행 테스트 결과

| 테스트 | 구분 | 결과 |
|---|---|---|
| ToolSearch "adpick" (세션 MCP) | 연결 확인 | 0건 → MCP 미연결 |
| `curl https://adpick.co.kr/mcp/v1` | 연결 확인 | 프록시 403 (허용 목록 밖) |
| Composio 도구 검색 | 연결 확인 | 애드픽 툴킷 없음 |
| n8n exec **#1082** (`DREAM R46 Adpick Feed Test`, manual) | **실행 + 결과 확인** | success, 3.8초, 핫딜 30건 + 추천 29건 수신 |
| Make 6599895 / 6600145 | 읽기만 | 스텁·합성으로 확인, 실행 안 함 |
| Windmill 검색 | 연결 확인 | 0건 |
| GitHub 후보 3종 README·라이선스 | 조사 | 위 표 |

구분: **연결 확인** = 붙어 있는지만 봄 / **실행** = 실제 호출 / **결과 확인** = 응답 내용을 검사함.

## 9. ACK → EXECUTE → RESULT → VERIFY (Claude 담당분)

| 트랙 | ACK | EXECUTE | RESULT | VERIFY |
|---|---|---|---|---|
| A | ✅ | ✅ (탐색) | MCP 미연결 | ✅ 3경로 교차 확인 |
| B | ✅ | ⚠️ 구형 REST만 | B3만 부분 PASS | ✅ exec #1082 데이터 확인 / MCP는 HOLD |
| C | ✅ | ✅ (설계·샘플) | 흐름과 체크리스트 | ⏳ Gemini 검증 대기 |
| D | ✅ | ✅ | 3종 평가 | ⏳ GitHub Scout 교차 검증 대기 |
| E | ✅ | – | 역할표 아래 | ⏳ GPT HQ 검수 대기 |

## 10. 다음 작업 지시서 (R2)

**JOB_ID: `DF-92-ADPICK-CLAUDE-PARALLEL-R2`**

1. **[사용자]** 애드픽 MCP가 실제로 연결된 곳(claude.ai 커넥터 / ChatGPT / Gemini)을 알려 주거나, 이 Claude Code 환경에 같은 계정으로 커스텀 커넥터를 붙일지 정한다. 붙이면 기존 OAuth를 재사용하고 새로 발급하지 않는다. 네트워크 허용 목록에 `adpick.co.kr`을 추가해야 할 수도 있다.
2. **[Gemini]** MCP가 붙은 쪽에서 `tools/list` 원문을 받아 원장 `confirmed_tools`를 채운다. 동시에 OAuth 계정과 n8n affid가 같은지 대조한다.
3. **[Claude]** 도구 목록을 받으면 B1, B2, B3, B5, B6, B7을 **읽기 전용**으로 실행해 입력·출력·제한을 기록한다.
4. **[사용자 승인]** 테스트 상품(①/② 중 하나)으로 수익링크 1개 발급(B4). 발급 후 클릭 귀속 확인은 실제 구매 없이 링크 리다이렉트만 본다.
5. **[GitHub Scout]** claude-prompts-mcp 설치 승인 후 `:: 광고표시` gate와 블로그/인스타 `>>` 템플릿 2개를 만들고, Gemini CLI로 `skills:export` 한다.
6. **[GPT HQ]** Make 스텁 2개를 남길지 정하고, 합성 숫자가 다른 원장에 실적으로 들어갔는지 검수한다.

### 역할표 (TRACK E)

| AI | 역할 | 애드픽 접근 |
|---|---|---|
| GPT HQ | 총괄 통제·결과 검수, 승인 게이트 운영 | 원장 읽기 |
| Claude | 상품 분석, 타깃·전략, 블로그·인스타 초안 | n8n 피드(현재) → MCP 읽기(연결 후) |
| Gemini | 연결 환경·실행 가능성 검증, 표시 문구 검증 | MCP `tools/list`, 계정 대조 |
| GitHub Scout | 오픈소스 확보, 템플릿·게이트 구현 | 없음 |

공통 규칙: JOB_ID 하나를 공유한다. 각 단계는 ACK → EXECUTE → RESULT → VERIFY. 외부 게시, 광고 집행, 계정 변경, 새 결제와 토큰은 사전 승인을 받는다.
