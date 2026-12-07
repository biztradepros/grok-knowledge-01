# 모션 Skill 도서관 · 스마트 라우팅 체계 (R162 부속)

작성 2026-12-07, Claude Native. 대상: GitHub 의 Claude/Codex 모션 그래픽 Skill 을 Notion 지식방에 계속 입고하고, 필요할 때 맞는 것만 골라 쓰는 방법.
실행 가능한 시제품: `catalog.json`(카드 16장), `CARD_SCHEMA.json`(입고 규격), `route.py`(입고 관문 + 라우터), `tests/`(14건).

---

## 1. 분석: 왜 "도서관"이어야 하나

### 1-1. 문제는 양이 아니라 네 가지 마찰이다
| 마찰 | 지금 실제로 생긴 일 | 결과 |
|---|---|---|
| **권리** | 14개 중 원문으로 라이선스를 확인한 것은 4개(C01·C07 MIT, G01 Apache-2.0, C06 독점). 10개는 UNKNOWN | 확인 전 흡수하면 되돌리기 어렵다. C06 은 실제로 흡수 금지 |
| **버전** | 14개 모두 고정 커밋이 없다(G04 만 95b307d 를 본 적 있음) | 같은 "스킬"이 내일 다른 내용이 된다. 재현 불가 |
| **중복·이름** | 같은 기능(이징·스프링·마스크)이 G03·G04·C07·motion-director 에 겹친다. 저장소 이름과 기능이 일치하지 않는다 | 이름으로 찾으면 못 찾거나 같은 것을 두 번 산다 |
| **맥락·조회 비용** | Notion SQL 조회는 워크스페이스 공용 한도가 있다. 오늘 이 작업 중에도 한도에 걸렸다. 스킬 본문을 전부 읽으면 모델 맥락이 넘친다 | 라우팅을 Notion 실시간 조회나 "전부 읽기"에 기대면 멈춘다 |

별점은 이 네 가지 중 어느 것도 해결하지 못한다. 그래서 별점은 **동점 정리용**으로만 쓴다(라우터에서 별점 100만 배 차이도 기능 1개 일치를 못 넘게 고정, 테스트 `test_stars_only_break_ties`).

### 1-2. 도서관이 이미 푼 문제와 대응
| 도서관 | 스킬 지식방 | 이 체계에서 |
|---|---|---|
| 수서(사들임) | GitHub·트래커·라운드 보고에서 후보 발견 | `DISCOVERED` |
| 납본 확인 | 라이선스 원문, 고정 커밋 | `SOURCE_CHECKED` (+커밋은 `EVALUATED` 전 필수) |
| 목록카드 | 2~3문장 요약 + 패싯 | `CARD_SCHEMA.json` 한 장 |
| 청구기호 | 서가 위치 = 1차 분류 | `MOT-EASE-002` 같은 call_no |
| 주제명 표목 | 사람 말 → 통제 어휘 | `route.py` 의 `VOCAB` 색인어 사전 |
| 대출 규칙 | 열람용·관외대출·귀중본 | 모드 `research / draft / production` |
| 대출 기록 | 누가 무엇을 언제 썼나 | 라우팅 영수증(catalog sha256 포함) → 원장 |
| 제적(폐기) | 낡은 판 정리 | `DEPRECATED`, 개정은 새 카드 + 이전 카드 링크 |
| 금서·저작권 보류 | 권리 문제 자료 | `HOLD_SOURCE` (어느 모드에서도 대출 0) |

### 1-3. 핵심 설계 원칙 다섯
1. **카드만 늘 펼쳐 두고, 책은 고른 뒤에 연다.** Claude Skill 자체가 이름·설명만 항상 맥락에 두고 본문은 필요할 때 여는 구조다. 도서관도 같다: 라우터는 카드(요약·패싯)만 보고, 고른 카드의 `entrypoint` 만 연다(`load_only`).
2. **정본은 git, 열람은 Notion, 사건은 원장.** 셋을 섞지 않는다. 새 데이터베이스는 만들지 않는다.
3. **승격은 단방향 관문, 증거 없이는 한 칸도 못 오른다.** 관문 규칙은 코드(`validate`)로 강제한다.
4. **사람 승인은 사람만.** `PRODUCTION`·`human_approved: true` 는 AI 가 쓰지 않는다(쓰면 관문에서 FAIL).
5. **빈칸도 결과다.** 라우터가 못 찾으면 "책이 없음(입고 요청)"과 "책은 있는데 승격 전(승격 심사)"을 구분해 돌려준다.

---

## 2. 체계: 3층 저장소

```
 GitHub 원본 (외부 저장소, 고정 커밋)        ← 복제하지 않는다. 주소+커밋만 기록
        │  수서·권리 확인
        ▼
 ① 카드 정본  git: library/motion-skills/catalog.json   ← 라우터가 읽는 유일한 입력
        │  내보내기(tags)                    │ 영수증
        ▼                                     ▼
 ② 열람 서가  Notion ROOM85 (기존 DB)      ③ 사건 기록  NEX EVENT LEDGER (기존 DB)
    사람이 찾고 보는 곳                         입고·승격·대출·제적 이벤트
```

- **왜 정본이 Notion 이 아니라 git 인가**: diff·리뷰·되돌리기·해시가 되고, 조회 한도가 없고, 라우터가 오프라인으로 돈다. Notion 은 사람이 훑어보고 필터하는 서가로 쓴다.
- **ROOM85 는 스키마를 바꾸지 않는다.** 패싯은 기존 `Tags` 열에 고정 문법으로 넣는다(`route.py tags` 가 생성):
  `call:MOT-EASE-001; st:SOURCE_CHECKED; lic:MIT/principles; fn:motion-fundamentals,safe-zone,...; stage:motion,qa; eng:agnostic; dom:shortform`
  `Category`(C01~C12)는 기존 라운드 분류 그대로 두고, 청구기호는 `Aliases` 나 `Tags` 의 `call:` 로 연결한다.
  나중에 Notion 에 select 속성(Stage/Engine/Status) 을 추가하면 서가 보기가 좋아지지만, 그건 사람이 결정할 스키마 변경이다.
- **연결 키**: 카드 `id`(C01, G03, INT-…) = ROOM85 이름 접두 = 원장 `Asset IDs`. 원장 `Event ID` 는 카드 `evidence.receipts` 에 들어간다.

---

## 3. 분류표 (청구기호)

### 3-1. 1차 분류 = 청구기호 류(類)
| 코드 | 서가 | 예 |
|---|---|---|
| `MOT-DIR` | 연출·아트 디렉션 | C03 huashu-motion, R160 motion-director, (C06 보류) |
| `MOT-STY` | 스타일·레퍼런스 | C01 mg-styles-15, C02 openmotion |
| `MOT-SHOT` | 샷·스토리보드·카메라 | C04 animate, G02 shotcraft, G06 motionboard |
| `MOT-EASE` | 움직임 원리(이징·스프링·마스크·순차) | C07 iart-ai, G03 gsap-skills |
| `MOT-COMP` | 효과·합성 | C05 pixelfx |
| `MOT-RENDER` | 렌더 엔진·완성 스킬 | G01 hyperframes, G04 remotion skills, INT 패딩 카드 |
| `MOT-QA` | 검수·게이트 | (비어 있음 → 입고 대상) |
| `MOT-EDIT` | 편집 | G05 herk-edit-kit |
| `MOT-LIB` | 사전·어휘 | G07 motion-prompt |

### 3-2. 다면 패싯 (한 책을 여러 서가에서 찾게)
| 패싯 | 값 | 라우팅에서의 쓰임 |
|---|---|---|
| function | easing, spring, mask-reveal, stagger, safe-zone, shot-recipe, product-card … | 가장 큰 가중치(일치 1개당 3점) |
| stage | brief → direction → style → storyboard → motion → render → qa → edit | 공정 순서대로 단계마다 한 권씩 엮는다 |
| engine | pillow-ffmpeg, remotion, html-hyperframes, gsap-html, prompt, agnostic | 승인된 실행 환경에 없는 엔진은 감점 |
| output | mp4-9x16, png-drafts, rules, shot-list … | 산출 형식 확인 |
| domain | fashion, shopping, shortform, brand, general | 분야 가점 |
| license.use | code / principles / none / unknown | 대출 자격(하드 필터) |
| status | 아래 상태 기계 | 대출 자격(하드 필터) |

---

## 4. 입고 공정 (지속 입고 = 매 라운드 같은 의식)

### 4-1. 상태 기계 (단방향)
```
DISCOVERED ─권리 원문 확인─▶ SOURCE_CHECKED ─카드 작성─▶ CARDED ─고정 커밋+로컬 시험─▶ EVALUATED
      │                            │                                                      │
      └──독점/금지 발견──▶ HOLD_SOURCE (대출 0)          독립 재현(GPT/Codex)+원장 영수증 ▼
                                                                                   ROUTABLE
                                                         사람 승인(실물 1건 포함) ▼
                                                                                   PRODUCTION
   어느 단계든 ──대체·낡음──▶ DEPRECATED (새 카드가 옛 카드를 가리킴)
```
`route.py validate` 가 강제하는 규칙:
- `SOURCE_CHECKED` 이상인데 라이선스 UNKNOWN → FAIL
- `EVALUATED` 이상인데 커밋 UNKNOWN 또는 시험 증거 NONE → FAIL
- `ROUTABLE` 이상인데 원장 영수증 없음 → FAIL
- `PRODUCTION` 인데 `human_approved` 아님 → FAIL. `human_approved: true` 인데 `PRODUCTION` 아님 → FAIL
- 라이선스 `use: none` ↔ `HOLD_SOURCE` 짝 불일치 → FAIL
- 청구기호·ID·저장소 URL 중복 → FAIL (같은 책 두 번 수서 방지)

### 4-2. ROOM85 기존 Status 와의 대응 (스키마 변경 없음)
| 카드 status | ROOM85 Status |
|---|---|
| DISCOVERED, SOURCE_CHECKED, CARDED | REPORTED |
| EVALUATED | REPORTED (Tags 의 `st:EVALUATED` 로 구분) |
| ROUTABLE | READBACK (독립 재현이 곧 readback) |
| PRODUCTION | READBACK + 원장 Human check ✔ (사람만) |
| 일부만 확인 | PARTIAL |
| HOLD_SOURCE | HOLD_SOURCE |

### 4-3. 한 라운드의 입고 순서 (누가)
| 단계 | 하는 일 | 담당(기존 역할 유지) | 산출 |
|---|---|---|---|
| 1 수서 | 트래커·GitHub topic·라운드 보고에서 후보. **카드 ID·URL 중복부터 확인** | GPT 운영봇 / Grok | 후보 목록(원장 NOTICE) |
| 2 권리·버전 | LICENSE 원문, 고정 커밋, archived 여부. 직접 읽었는지 중계인지 기록 | Gemini/Grok (R162 역할 C: 누락 출처·라이선스만) | `SOURCE_CHECKED` 또는 `HOLD_SOURCE` |
| 3 목록 | 카드 작성: 요약 2~3문장, 패싯, 청구기호. 본문 복제 없음 | Claude | `catalog.json` PR(브랜치), `validate` PASS |
| 4 시험 | 원리를 기존 엔진(Pillow/FFmpeg)에서 재현하는 최소 시험 | Claude Native | `EVALUATED` + 커밋·테스트 |
| 5 독립 재현 | 다른 실행자가 같은 커밋으로 재현 | GPT/Codex | `ROUTABLE` + 원장 영수증 |
| 6 서가 | `route.py tags` 결과를 ROOM85 Tags 에 반영, 원장 이벤트 | 운영봇 | Notion 열람 가능 |
| 7 승인 | 실물 소재 1건 + 가독성 + 사람 승인 | **사람만** | `PRODUCTION` |
| 8 점검 | 분기마다 커밋 변화·라이선스 변경·중복 정리 | 운영봇 | `DEPRECATED`, 개정 카드 |

자동화(정기 수집 등)는 지금 켜지 않는다. 위 순서를 몇 라운드 손으로 돌려 규칙이 안정된 뒤, 사람이 켤지 결정한다.

---

## 5. 스마트 라우팅

### 5-1. 흐름
```
요청 문장 ─▶ ① 색인어 해석(VOCAB) ─▶ ② 대출 심사(하드 필터) ─▶ ③ 점수 ─▶ ④ 공정 엮기 ─▶ ⑤ 영수증
             기능·단계·분야          상태·권리·금서            기능3·단계2·분야1      단계마다 1권      고른 것/뺀 것/빈칸
                                                             엔진±·증거1·상태0.5                    load_only 만 연다
                                                             별점 0.1×log
```
1. **해석**: 사람 말을 통제 어휘로 바꾼다("순차 등장" → `stagger`, "패딩" → `product-card`·fashion). LLM 이 구조화된 의도(`--need`)를 직접 넘겨도 된다. 사전에 없는 요청은 "분류 불가"로 돌려 사전을 보강한다(조용히 "없음"으로 처리하지 않는다).
2. **대출 심사**(점수 전에 먼저 거른다):
   | 모드 | 최소 상태 | 허용 권리 | 용도 |
   |---|---|---|---|
   | research | DISCOVERED | code, principles, unknown | 읽고 비교만. 흡수 금지 표시 |
   | draft | EVALUATED | code, principles | 시안·내부 시제품 |
   | production | ROUTABLE | code | 실제 납품 |
   `HOLD_SOURCE`·`DEPRECATED`·`use: none` 은 모든 모드에서 제외(테스트로 고정).
3. **점수**: 기능 일치가 가장 크고, 인기(별점)는 동점 정리용.
4. **공정 엮기**: 같은 종류 상위 5개가 아니라, 요청한 단계마다 한 권씩 골라 파이프라인을 만든다(예: storyboard=G02, motion=G03).
5. **영수증**: `catalog_sha256`, 모드, 고른 카드와 이유, 뺀 카드와 이유, 빈칸, `load_only`, 다음 할 일. 원장에 남기면 "어떤 판의 목록으로 무엇을 빌렸나"가 재현된다.

### 5-2. 지금 카탈로그로 돌린 실제 결과
| 요청 | 모드 | 결과 |
|---|---|---|
| "여성 패딩 상품 숏폼 카드, 순차 등장 마스크, 한글, 렌더" | draft, 엔진 pillow-ffmpeg | style·motion·render 모두 INT 패딩 카드(MOT-RENDER-003). 여는 파일은 그 SKILL.md 하나 |
| 같은 요청 | production | 고를 것 없음 → "승격 심사 요청: MOT-RENDER-001/002/003". 아직 ROUTABLE 이 없다는 사실이 그대로 드러남 |
| "샷 레시피와 카메라 무브, 이징" | research | storyboard=G02 shotcraft, motion=G03 gsap-skills. 둘 다 라이선스 미확인이라 "흡수 금지" 표시. C06 은 제외 목록에 이유와 함께 |
| "3D 파티클 물리 시뮬레이션" | draft | "분류 불가" → 사전 보강·입고 요청 |

---

## 6. 현재 서가 상태 (16장)
| 상태 | 수 | 카드 |
|---|---|---|
| EVALUATED | 1 | INT-WPMC 패딩 모션 카드 @68b3fbb (R165 V1, rev5) |
| SOURCE_CHECKED | 4 | C01 MIT, C07 MIT, G01 Apache-2.0, R160 motion-director MIT(중계 확인) |
| DISCOVERED | 10 | C02 C03 C04 C05 G02 G03 G04 G05 G06 G07 (라이선스·커밋 미확인) |
| HOLD_SOURCE | 1 | C06 독점 |
| ROUTABLE / PRODUCTION | 0 | — |

**다음 입고 우선순위**(라우팅 빈칸과 R162 우선 목록 기준):
1. G03 gsap-skills, G02 shotcraft: 라이선스·커밋 확인(→ `MOT-EASE`, `MOT-SHOT` 서가가 draft 에서 열림)
2. G04 remotion-dev/skills: 라이선스 확인(스프링은 이미 재현 시험 있음 → 바로 EVALUATED 후보)
3. INT-WPMC: GPT/Codex 독립 재현 → ROUTABLE (production 서가의 첫 책)
4. `MOT-QA` 서가가 비어 있음: 검수 스킬 수서

---

## 7. 측정 (도서관이 잘 굴러가는지)
| 지표 | 정의 | 지금 |
|---|---|---|
| 권리 확인율 | SOURCE_CHECKED 이상 / 전체(보류 제외) | 5/15 |
| 고정 커밋율 | 커밋 있는 카드 / 전체 | 2/16 |
| 대출 가능 수 | 모드별 eligible 카드 | research 15, draft 1, production 0 |
| 빈칸 비율 | 라우팅 영수증 중 gap 있는 비율 | 영수증 원장 기록 시작 후 측정 |
| 입고 소요 | DISCOVERED → SOURCE_CHECKED 일수 | 원장 이벤트로 측정 |

---

## 8. 단계별 도입
| 단계 | 내용 | 상태 |
|---|---|---|
| 0 | 카드 규격, 카탈로그 16장, 입고 관문, 라우터, 테스트 14건 | **이번에 완료(브랜치)** |
| 1 | 14개 라이선스·커밋 백필(Gemini/Grok), ROOM85 Tags 반영 | **R163·R165 진행**: G02·G03 → SOURCE_CHECKED, G04 → HOLD_SOURCE(라이선스 표시 없음, 95b307d), C01 고정 96dbd78 유지(head 3d7fcf7 은 다음 merge, 오류 아님). 남은 미확인 7장 |
| 1a | R163 입고 델타: INT-WPMC 에 고급 모션 3종 기능(editorial-mask, spotlight-reveal, inset-cutout, recipe-select)과 색인어(에디토리얼·룩북, 스포트라이트, 런웨이·컷아웃, 레시피) 추가, 카탈로그 0.2.0, 테스트 15건 | 완료(브랜치) |
| 2 | 라우팅 영수증을 원장 이벤트로 기록, Notion 서가 보기(청구기호별 필터) | 사람 결정 후 |
| 3 | 정기 수서 자동화, 다른 분야(쇼핑 카피·썸네일) 서가 추가 | HOLD: 사람 승인 전 켜지 않음 |

## 한계
- 별점·기능 설명은 R162 페이지의 공개 스냅샷이다. 10개 카드의 기능 패싯은 그 한 줄 설명에서 옮긴 것이라, 원문 확인 때 고쳐야 할 수 있다.
- 색인어 사전은 작은 규칙표다. 의미 검색(임베딩)은 카드가 수백 장을 넘을 때 2차 정렬로 붙인다. 그때도 하드 필터(권리·상태)는 규칙으로 남긴다.
- 이 체계 자체는 아직 사람 승인 전이다.
