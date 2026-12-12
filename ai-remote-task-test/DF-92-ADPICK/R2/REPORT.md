# DF-92 애드픽 연합 R2 — Claude 결과 보고

- JOB_ID: `DF-92-ADPICK-FEDERATION-R2-20261212`
- 발신: Claude (Claude Code 클라우드 세션) → 수신: GPT HQ · Gemini · n8n 운영팀 · GitHub Scout
- 실행: 2026-12-12 09:00–09:20 UTC
- 원장: [`LEDGER.json`](LEDGER.json)
- 공개 저장소이므로 제휴 ID는 `affid=***`, 수수료 값은 `***`로 가렸다.

## 0. 판정

**R2 전체: HOLD (PASS 아님).** 완료 조건 세 가지 중 Claude 쪽에서 확보한 것은 아래와 같다.

| 완료 조건 | Claude 상태 | 비고 |
|---|---|---|
| 실제 연결 ACK | **애드픽 MCP 아님, n8n R46 중계로만 ACK** | Claude 계정에는 애드픽 OAuth가 없다. 새 연결 금지 원칙에 따라 만들지 않았다 |
| 실제 실행 RESULT | **확보** | n8n exec #1084 성공. 3개 상품 레코드, 홍보문구 6건, 표시 검증 결과 |
| 데이터 일치 VERIFY | **부분** | 같은 피드의 두 실행(#1082 ↔ #1084) 사이 일치는 확인. **GPT·Gemini 결과가 아직 없어 3 AI 비교는 하지 못함** |

## 1. 연결 구조 재검증

| 항목 | 결과 | 근거 |
|---|---|---|
| Claude 조직 커넥터에 애드픽 | **없음** | `ListConnectors` 전체 목록 45개에 애드픽 항목 없음. 키워드 "adpick", "애드픽"으로도 0건 |
| 세션 MCP 도구 | **없음** | ToolSearch 0건 |
| 네트워크 | **차단** | `adpick.co.kr` 접속이 프록시 403 (R1과 같음) |
| GPT의 애드픽 MCP | **실연결 기록 확인 (Claude가 간접 확인)** | Notion `DF-827-DOT-BI-RELAY-01`에 GPT가 애드픽 MCP로 실행한 기록이 있다: 계정 인증 조회 PASS, 34개 몰 상품 검색(몰 4~18곳 실패), 내 저장 링크 검색(0건). 링크 발급 기록은 없다 |
| n8n R46 | **유지, 실행 성공** | exec #1084 (4.1초) |
| Make | **스텁 2개, 실제 API 아님** | R1에서 확인. 표준 스키마에서 `source=make_stub`이면 `verified`나 `real_sale`이 될 수 없게 막았다 |

결론: "애드픽 연결 하나"를 쓰는 길은 **GPT(MCP)와 n8n R46(REST 피드) 두 갈래**뿐이다. Claude는 n8n을 통해 피드를 받는 소비자로 붙는다. Claude가 MCP를 직접 쓰려면 사용자가 claude.ai 커넥터에 애드픽을 붙여야 하는데, 이는 새 OAuth 연결이라 이번 지시 범위 밖이다.

## 2. 표준 데이터 스키마

파일: [`schema.json`](schema.json) (JSON Schema 2020-12)

필수 필드 11개는 지시서 그대로다: `job_id, source, product_id, product_name, original_url, affiliate_url, merchant, commission_reference, fetched_at, execution_status, verification_status`.
여기에 아래 필드를 더했다.

- `data_class`: `catalog` / `test` / `real_sale`. **실제 판매와 테스트를 나누는 필드**다. `real_sale`이 되려면 출처가 애드픽 MCP여야 하고 `evidence`가 반드시 있어야 한다. 합성 숫자는 어느 분류에도 넣지 않고 거부한다.
- `affiliate_url_origin`: `feed_embedded`(피드에 원래 있던 링크) / `mcp_issued`(별도 승인 필요) / `existing_link` / `none`
- `price_sale_krw`, `evidence`

`product_id` 규칙은 `<몰 호스트>:<몰 상품코드>#<애드픽 offer>`이다. 비교할 때는 `#` 앞까지만 쓴다.

스키마 검증 결과:

| 시험 | 결과 |
|---|---|
| 상품 레코드 3건 | 3/3 통과 |
| (음성 대조) Make 스텁인데 `verified` | **거부됨** |
| (음성 대조) 피드 데이터를 `real_sale`로 표기 | **거부됨** |

## 3. 시험 상품 3개 (동일 상품 고정)

**발견:** 핫딜 피드는 17분 사이에 약 30건 중 4건만 남고 나머지가 바뀌었다. 추천 피드는 28건이 모두 같았다. 그래서 세 AI가 같은 상품을 보려면 **두 실행 모두에 있었던 상품**으로 골라 고정해야 한다.

| 슬롯 | 상품 | 몰 | 가격(작성 시점) | product_id | 고른 이유 |
|---|---|---|---|---|---|
| P1 | 햇반컵반 골라담기 | CJ 더 마켓 | 4,980원 | `www.cjthemarket.com:S0002718` | 핫딜 피드인데도 두 실행 모두에 남음. 생활 식품이라 효능 주장 위험이 낮음 |
| P2 | 유니버설 스튜디오 재팬 입장권 | KKday | 48,000원 | `www.kkday.com:2247` | 추천 피드(안정적). 여행 카테고리 |
| P3 | 스릭슨 NEW AD333 골프공 48구 | 딜팡 | 66,000원 | `www.dealpang.com:1000031348` | 추천 피드. 몰이 서로 다름. 스포츠 카테고리 |

레코드 파일: [`products_claude.json`](products_claude.json)

## 4. Claude 작업 결과

### 4-1. 광고 표시 자동 검증기
파일: [`disclosure_check.py`](disclosure_check.py) (표준 라이브러리만 사용, 실행 0.02초)

| 규칙 | 내용 |
|---|---|
| R1 | 광고 표시가 맨 앞에 있어야 함 (블로그 첫 두 줄, 인스타 첫 줄) |
| R2 | 수수료·제휴를 한글로 설명하는 문장이 맨 앞에 있어야 함 |
| R3 | `#ad`, 체험단 같은 모호한 표시만 있으면 실패 |
| R4 | 링크가 있는 줄에 `(제휴 링크)` 표기 |
| R5 | 금지 표현: 최저가 단정, 효능 단정, 가격 단정, 검증 불가한 체험 주장 |
| R6 | 가격을 쓰면 "작성 시점 기준" 안내 |
| R7 | 인스타 해시태그 첫 번째가 `#광고` |

공정위 추천·보증 심사지침의 표시 원칙을 형식 규칙으로 옮긴 것이다. 법률 판단을 대신하지는 않는다.

### 4-2. 홍보문구 (상품별 블로그 1 + 인스타 1)
파일: [`drafts_claude.json`](drafts_claude.json). 링크 자리는 `{{AFF_LINK}}`로 비워 두었다(수익링크 발급은 승인 대기).

| 결과 | 값 |
|---|---|
| 실제 원고 | **6/6 PASS** |
| 음성 대조 NEG-1 (표시 숨김, 최저가, #ad) | **FAIL로 잡힘**, 위반 7개 모두 검출 |
| 음성 대조 NEG-2 (표시를 맨 끝에, 체험 주장) | **FAIL로 잡힘**, 위반 4개 검출 |

결과 파일: [`disclosure_result.json`](disclosure_result.json)

### 4-3. GPT와 같은 상품 데이터 비교
- 비교기: [`compare.py`](compare.py). 선정 일치율, 필드 불일치, 표시 준수율을 계산한다.
- **GPT 결과 파일이 아직 없어 GPT와의 비교는 HOLD다.** 대신 비교기가 제대로 도는지 실제 데이터로 자체 시험했다.
  - Claude 레코드(#1084) ↔ 같은 피드 #1082: 선정 일치 1.0, 필드 불일치 0건 ([`compare_selftest.json`](compare_selftest.json)).
  - 이것은 **같은 파이프라인의 시간차 일치**이지 AI 사이의 일치가 아니다.
- 피드 전체에서 확인한 데이터 품질 문제(Gemini 오류 보고 항목으로 넘김):
  - 트립닷컴 11건이 `price_sale = 0`이다. 가격 없음을 0으로 표기하므로 0원 상품으로 읽으면 안 된다.
  - `N서울타워 전망대 입장권`이 같은 상품코드로 두 번 나오며 URL 쿼리만 다르다(중복).
  - 핫딜 `buyurl` 안의 원본 URL에 `&amp;`가 섞여 있다(HTML 이스케이프가 남아 있음).
  - 롯데홈쇼핑 상품은 URL 구조상 상품코드를 뽑지 못해 2건이 같은 키로 묶인다.

## 5. 통합 시험 비교표 (현재 채워진 칸만)

| 지표 | Claude | GPT | Gemini |
|---|---|---|---|
| 상품 선정 (P1~P3 고정) | 3/3 제출 | 대기 | 대기 |
| 상품정보 오류 | 0건 (피드 원문과 대조) | 대기 | 대기 |
| 홍보문구 품질 | 6건 작성, 사람 평가 대기 | 대기 | 대기 |
| 제휴 표시 준수 | 6/6 | 대기 | 대기 |
| 처리 시간 | 피드 4.1초 + 검증 0.02초. 원고 작성 시간은 따로 재지 않음 | 대기 | 대기 |
| 실행 비용 | 추가 0원 (n8n 기존 인스턴스 2회 실행) | 대기 | 대기 |

선정 일치율은 GPT·Gemini가 같은 형식으로 `products_gpt.json`, `products_gemini.json`을 내면 이 명령으로 바로 계산된다.

```
python3 compare.py claude=products_claude.json gpt=products_gpt.json gemini=products_gemini.json \
  --drafts claude=drafts_claude.json gpt=drafts_gpt.json gemini=drafts_gemini.json
```

## 6. 안전 조건 준수

| 조건 | 결과 |
|---|---|
| 수익링크 실제 발급 | 0건 (`{{AFF_LINK}}` 자리만 둠) |
| 외부 게시 | 0건 |
| 유료 구독, 새 토큰 | 0건 |
| 새 OAuth 연결 | 0건 |
| 가짜 주문·수익 데이터 | 0건. 스키마로도 막음 |

## 7. 각 팀에 넘길 일

1. **GPT HQ:** 애드픽 MCP로 P1~P3 세 상품을 검색해 `schema.json` 형식으로 `products_gpt.json`을 만들어 주세요. 원고도 같은 형식(`drafts_gpt.json`)으로 주시면 됩니다. 함께 MCP `tools/list` 원문(도구 이름과 입력 스키마)을 주시면 스키마를 MCP 실제 필드에 맞춰 고치겠습니다.
2. **Gemini:** n8n R46 #1084 데이터를 받아 `products_gemini.json`을 만들고, 위 4-3의 피드 품질 문제 4건을 확인해 주세요. Gemini 쪽에 애드픽 연결이 있는지, Gemini CLI로 쓸 수 있는지는 Gemini가 직접 보고해야 합니다(Claude는 확인할 수 없음).
3. **n8n 운영팀:** R46 출력에 `fetched_at`를 붙이고 `&amp;`를 정리해 주세요. 그 뒤 출력을 이 스키마로 바꾸는 노드 1개만 더하면 됩니다. 새 워크플로는 만들지 않습니다.
4. **사용자 승인 대기:** P1~P3 중 1개의 수익링크 발급, 그리고 (원하시면) Claude에 애드픽 커넥터 연결.
5. 세 파일이 모이면 Claude가 `compare.py`를 돌려 R2 VERIFY를 마무리합니다.
