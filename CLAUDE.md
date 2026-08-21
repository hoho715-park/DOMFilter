## 0. 한 줄 요약

**"DOM 정보를 활용하여 LLM이 생성한 Test Case의 품질을 어떻게 향상시킬 수 있는가?"**
를 검증하기 위한 연구용 웹 도구를 만든다. 사용자가 SRS(요구사항 명세)와 대상 웹페이지의 **URL**을 입력하면:

```
SRS → LLM → Initial Test Cases → DOM Filter → Refined Test Cases → Quality Evaluator → TQS
```

파이프라인이 실제로 동작하고, Initial vs Refined 품질을 7개 지표로 비교해서 보여주는 풀스택 웹앱을 만든다.

이전에 브라우저 아티팩트(HTML 단일 파일)로 프로토타입을 만들었으나, CORS 제약으로 URL을 직접 못 불러오고
HTML을 수동으로 붙여넣어야 했다. **이번 버전의 핵심 개선점은 서버에서 Playwright로 실제 URL의 DOM을
직접 렌더링/추출**하는 것이다.

---

## 1. 기술 스택 (이 조합으로 고정)

- **프레임워크**: Next.js 14+ (App Router), TypeScript
- **DOM 추출**: Playwright (서버 사이드, headless Chromium) — SPA 동적 렌더링 대응
- **LLM**: `@anthropic-ai/sdk` (Anthropic Messages API), 모델은 `claude-sonnet-4-5` 계열 최신 버전 사용, 환경변수 `ANTHROPIC_API_KEY`로 키 주입
- **DB**: SQLite + Prisma ORM (로컬 개발 기준. 배포 시 Postgres로 쉽게 전환 가능하도록 Prisma 스키마 작성)
- **스타일링**: Tailwind CSS
- **차트**: recharts (막대/레이더 비교 차트)
- **패키지 매니저**: pnpm

---

## 2. 핵심 도메인 로직 (반드시 그대로 구현할 것)

### 2.1 DOM 요소 추출 스키마

Playwright로 페이지를 로드한 뒤, 다음 셀렉터의 요소를 모두 추출한다:
`input, textarea, select, button, a[href]`

각 요소마다 아래 정보를 추출:

```ts
type DomElement = {
  selector: string;        // 안정적인 CSS 셀렉터 (id 우선, 없으면 nth-of-type 경로)
  tag: string;
  type: string;             // input의 type 속성, 혹은 tag명
  category:                 // 분류 규칙은 2.2 참고
    | "Input" | "Textarea" | "Select" | "Checkbox" | "Radio"
    | "FileUpload" | "Button" | "Link";
  label: string;            // label[for], aria-label, placeholder, 텍스트 등에서 추출
  attrs: {
    required: boolean;
    maxlength: number | null;
    pattern: string | null;
    min: string | null;
    max: string | null;
    disabled: boolean;
    readonly: boolean;
    hidden: boolean;        // hidden 속성, display:none, aria-hidden=true 모두 포함
  };
};
```

- SPA 대응: Playwright에서 `page.goto(url, { waitUntil: "networkidle" })` 후 추출. 로그인이 필요한 페이지는 1차 버전에서는 지원하지 않아도 됨(향후 과제로 명시).
- 추출된 요소가 너무 많을 경우(예: 50개 초과) 상위 우선순위(비-Link 요소 우선) 순으로 잘라서 LLM에 전달하되, **지표 계산의 분모는 전체 추출 요소 기준**으로 한다.

### 2.2 요소 분류 규칙

```
a[href]                          → Link
select                           → Select
textarea                         → Textarea
button, input[type=submit|button]→ Button
input[type=checkbox]             → Checkbox
input[type=radio]                → Radio
input[type=file]                 → FileUpload
input[그 외 text/email/... ]      → Input
```

### 2.3 파이프라인 단계

1. **Initial Test Case 생성 (LLM)**: SRS 텍스트를 입력받아 요구사항 목록(requirements)과 초기 Test Case 목록(test_cases)을 JSON으로 생성. 각 TC는 `{id, target_element, action, input_value, expected_result, related_requirement}`.
2. **DOM 추출 (Playwright, 결정적)**: 2.1 스키마대로 서버에서 실행.
3. **DOM Filter (LLM + 결정적 로직 혼합)**:
   - **Element Matcher**: 1차로 문자열 유사도(라벨/설명 기반 fuzzy match)로 매칭 시도 → 애매하거나 실패한 항목만 LLM에게 의미 매칭 요청(신뢰도 confidence 포함).
   - **Gap Detector**: 매칭되지 않은 테스트 가능 요소 목록 산출.
   - **Validation Augmenter**: `required/maxlength/pattern/min/max/type=email` 등 속성이 있는데 아직 테스트되지 않은 요소에 대해 새 Test Case 생성 (규칙 기반 템플릿 우선 사용, 문구 다듬기만 LLM 활용 가능).
   - **Edge Case Augmenter**: `hidden/disabled/readonly` 요소에 대해 새 Test Case 생성.
   - **Consistency Checker**: 매칭은 됐지만 TC의 표현과 DOM 라벨이 의미적으로 어긋나는 경우 탐지하고, DOM 라벨 기준으로 정정된 문구를 제안.
4. **Quality Evaluator (결정적 계산, LLM 자체 채점 금지)**: 아래 7개 지표를 실제 추출된 DOM 요소 집합을 분모로 서버에서 직접 계산.

### 2.4 품질 지표 계산 공식 (그대로 구현)

| 지표 | 계산식 |
|---|---|
| Requirement Coverage | `distinct(related_requirement in TCs) / total requirements` |
| DOM Coverage | `covered elements / total testable elements` |
| UI Coverage | 카테고리별 커버율의 평균 (카테고리별 `covered/total`을 구한 뒤 평균) |
| Validation Coverage | `covered validation-attr elements / total validation-attr elements` |
| Edge Case Coverage | `covered hidden/disabled/readonly elements / total such elements` |
| Navigation Coverage | `covered Link elements / total Link elements` |
| Semantic Consistency | `consistent matched elements / total matched elements` |

`TQS = 7개 지표의 평균` (기본값은 단순 평균. 추후 전문가 가중치/회귀 가중치로 바꿀 수 있도록 가중치를 설정 파일로 분리해둘 것)

이 표는 Initial Test Case 세트와 Refined Test Case 세트 각각에 대해 독립적으로 계산해서 Before/After로 비교한다.

---

## 3. 데이터 모델 (Prisma 스키마 초안)

```prisma
model Run {
  id              String   @id @default(cuid())
  createdAt       DateTime @default(now())
  targetUrl       String
  srsText         String
  domSnapshot     String   // 추출된 raw HTML 또는 요소 JSON 저장
  requirements    Json
  initialTestCases Json
  refinedTestCases Json
  metricsInitial  Json
  metricsRefined  Json
  llmModel        String
  notes           String?
}
```

추후 Ablation Study(RQ3)를 위해 `Run`에 `filterConfig Json` 필드를 추가해 어떤 서브모듈(Gap/Validation/EdgeCase/Consistency)을 켰는지 기록할 수 있게 설계해둘 것.

---

## 4. API 설계

- `POST /api/runs` : `{ targetUrl, srsText, filterConfig? }` 를 받아 전체 파이프라인 실행 후 결과 저장, 생성된 `Run` 반환.
  - 내부적으로 Playwright 실행 → LLM 2회 호출(Initial 생성, DOM Filter) → 지표 계산 → DB 저장 순서로 처리.
  - 처리 시간이 길 수 있으므로 스트리밍 또는 단계별 진행 상황을 Server-Sent Events(SSE)나 polling으로 프론트에 전달 (아티팩트 프로토타입의 "파이프라인 레일 + 로그" UX를 그대로 재현).
- `GET /api/runs` : 실행 기록 목록(페이지네이션).
- `GET /api/runs/:id` : 특정 실행의 전체 결과 상세 조회.
- `DELETE /api/runs/:id` : 실행 기록 삭제.

---

## 5. 프론트엔드 요구사항

이전 프로토타입(단일 HTML 아티팩트)의 UX와 정보구조를 그대로 계승하되, Next.js 컴포넌트로 재구성한다.

- **입력 화면**: SRS 텍스트 입력창, **URL 입력창**(이번 버전의 핵심 — 더 이상 HTML 붙여넣기 불필요), 샘플 데이터 버튼, 실행 버튼.
- **파이프라인 진행 화면**: 5단계 파이프라인 레일(SRS 입력 → LLM 생성 → DOM 추출 → DOM Filter 실행 → 지표 계산) + 실시간 로그 스트림.
- **결과 화면**:
  - TQS Before/After 큰 숫자 카드 + 상승폭
  - 7개 지표 Before/After 비교 바 차트 (recharts)
  - Initial vs Refined Test Case 2열 카드 비교, 각 카드에 출처 배지(initial/gap/validation/edge_case) 표시
  - Consistency Checker가 정정한 항목은 별도로 하이라이트
  - Refined Test Case JSON 다운로드 버튼
- **실행 기록 화면**: 저장된 Run 목록, 클릭 시 상세 결과 재조회, TQS 추이를 볼 수 있는 간단한 라인 차트.

### 디자인 톤

- 다크 테크니컬 툴 느낌 (개발자도구/터미널 계열). 배경은 짙은 차콜/네이비(`#0B0F14` 근방), 텍스트는 밝은 회백색.
- 헤더/데이터 폰트는 모노스페이스(예: IBM Plex Mono), 본문은 가독성 좋은 산세리프.
- 상태별 의미 있는 3색 강조: 매칭/통과=teal, 누락/신규=amber, 검증·엣지케이스 추가=violet, 불일치/실패=coral.
- 흔한 AI 생성 디자인 3종(크림+세리프+테라코타 / 근흑색+단일 형광 악센트 / 신문형 레이아웃)을 그대로 답습하지 말 것.

---

## 6. 비기능 요구사항

- `.env.example`에 `ANTHROPIC_API_KEY`, `DATABASE_URL` 명시.
- Playwright는 서버 환경(Node)에서만 실행되고 클라이언트 번들에 포함되지 않도록 API Route/Server Action에서만 import.
- LLM 호출 실패, JSON 파싱 실패, 페이지 로드 실패(잘못된 URL, 타임아웃) 각각에 대해 사용자에게 명확한 에러 메시지 표시.
- README에 로컬 실행 방법(`pnpm install`, `pnpm prisma migrate dev`, `pnpm dev`), 환경변수 설정법, Playwright 브라우저 설치(`pnpm exec playwright install chromium`) 안내 포함.
- 기본적인 단위 테스트: DOM 요소 분류 함수, 지표 계산 함수(Requirement/DOM/UI/Validation/EdgeCase/Navigation/Consistency)는 순수 함수로 분리하고 Vitest로 테스트 작성.

---

## 7. 빌드 순서 (Claude Code가 따라야 할 단계)

1. Next.js + TypeScript + Tailwind 프로젝트 스캐폴딩, Prisma 초기 설정(2절 스키마).
2. `lib/domExtractor.ts` — Playwright 기반 DOM 추출 + 분류 + 라벨 추출 로직 (2.1~2.2), 순수 함수로 테스트 가능하게 분리.
3. `lib/metrics.ts` — 2.4의 7개 지표 계산 함수, 순수 함수 + Vitest 테스트.
4. `lib/llm.ts` — Anthropic SDK 래퍼, Initial TC 생성 프롬프트 / DOM Filter 프롬프트 (프로토타입에서 사용한 프롬프트를 참고해 재작성, JSON 스키마 강제).
5. `app/api/runs/route.ts` 등 API 라우트 구현 (4절), SSE 또는 단계별 상태 업데이트 포함.
6. 프론트엔드 페이지/컴포넌트 구현 (5절 UX), recharts로 비교 시각화.
7. 실행 기록 목록/상세 페이지.
8. README, .env.example, 시드 스크립트(샘플 SRS + 테스트용 로컬 HTML 페이지 하나 포함해서 바로 데모 가능하게).
9. 마지막에 전체 파이프라인 e2e 확인: 샘플 URL로 실제 실행해보고 결과가 화면에 올바르게 표시되는지 검증.

---

## 8. 지금은 범위 밖 (향후 과제로 문서에만 남길 것)

- 로그인 필요한 페이지 지원
- Ablation Study 자동화(서브모듈 On/Off 조합 배치 실행)
- 다중 페이지(Multi-page navigation flow) 테스트 케이스 생성
- TQS 가중치 전문가 설문/회귀 기반 자동 산출
- 뮤테이션 테스팅 연계 결함 탐지력 검증