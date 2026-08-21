# DOM Filter

"DOM 정보를 활용하여 LLM이 생성한 Test Case의 품질을 어떻게 향상시킬 수 있는가?"를 검증하기 위한
연구용 웹 도구입니다. SRS(요구사항 명세)와 대상 웹페이지의 URL을 입력하면 다음 파이프라인이
실제로 동작합니다:

```
SRS → LLM → Initial Test Cases → DOM Filter → Refined Test Cases → Quality Evaluator → TQS
```

DOM 추출은 서버에서 Playwright(headless Chromium)로 실제 URL을 렌더링해 수행하므로,
CORS 제약 없이 SPA를 포함한 실제 페이지를 대상으로 실행할 수 있습니다.

## 기술 스택

- Next.js 14 (App Router) + TypeScript
- Playwright (서버 사이드 DOM 추출)
- Anthropic SDK (`@anthropic-ai/sdk`, `claude-sonnet-4-5`)
- SQLite + Prisma ORM
- Tailwind CSS, recharts
- Vitest (단위 테스트)

## 로컬 실행 방법

```bash
pnpm install
pnpm exec playwright install chromium

cp .env.example .env
# .env에 ANTHROPIC_API_KEY를 채워 넣으세요

pnpm prisma:migrate
pnpm dev
```

브라우저에서 http://localhost:3000 을 열고 "샘플 데이터 채우기" 버튼을 누르면
`public/sample-page.html`(회원가입 폼 데모 페이지)과 샘플 SRS로 바로 파이프라인을 실행해볼 수 있습니다.

### 환경 변수

`.env.example` 참고:

- `ANTHROPIC_API_KEY` — Anthropic Messages API 키. Initial Test Case 생성, DOM Filter의
  Element Matcher(LLM fallback)·Consistency Checker 단계에서 사용됩니다.
- `DATABASE_URL` — Prisma datasource URL. 로컬 개발 기본값은 `file:./dev.db` (SQLite)이며,
  배포 시 Postgres로 전환하려면 `prisma/schema.prisma`의 `provider`를 `postgresql`로 바꾸고
  이 값을 `postgresql://...` URL로 설정하세요.

### 데모 데이터 시딩 (선택)

```bash
pnpm dev            # 한 터미널에서 실행 중이어야 합니다 (샘플 페이지가 이 서버에서 서빙됨)
pnpm seed           # 다른 터미널에서 실행 — 샘플 SRS + 샘플 페이지로 실행 기록 1건 생성
```

## 테스트

DOM 요소 분류/라벨링 함수(`lib/domExtractor.ts`)와 7개 품질 지표 계산 함수(`lib/metrics.ts`)는
순수 함수로 분리되어 있으며 Vitest로 테스트됩니다.

```bash
pnpm test
```

## 프로젝트 구조

```
lib/
  types.ts          # 공유 도메인 타입
  domExtractor.ts    # Playwright DOM 추출 + 분류/라벨 순수 함수
  metrics.ts         # 7개 품질 지표 + TQS 계산 (순수 함수)
  metricWeights.ts   # TQS 가중치 설정 (기본: 단순 평균)
  similarity.ts       # 라벨 유사도 계산 (fuzzy matching)
  llm.ts             # Anthropic SDK 래퍼 + 프롬프트
  domFilter.ts       # Element Matcher / Gap Detector / Validation·Edge Case Augmenter / Consistency Checker
  pipeline.ts        # 5단계 파이프라인 오케스트레이션 + SSE 이벤트
  prisma.ts          # Prisma client singleton
app/
  page.tsx           # 입력 화면 + 파이프라인 진행 + 결과 (New Run)
  runs/page.tsx       # 실행 기록 목록 + TQS 추이
  runs/[id]/page.tsx  # 실행 기록 상세
  api/runs/route.ts          # POST(SSE 스트리밍 실행) / GET(목록)
  api/runs/[id]/route.ts     # GET(상세) / DELETE
components/           # PipelineRail, LogStream, MetricsBarChart, TqsCards, TestCaseCompare, ResultsView, RunTrendChart
prisma/schema.prisma  # Run 모델
prisma/seed.ts        # 데모 시드 스크립트
public/sample-page.html  # 데모용 로컬 테스트 페이지
```

## 품질 지표

| 지표 | 계산식 |
|---|---|
| Requirement Coverage | distinct(related_requirement in TCs) / total requirements |
| DOM Coverage | covered elements / total testable elements |
| UI Coverage | 카테고리별 (covered/total) 평균 |
| Validation Coverage | covered validation-attr elements / total validation-attr elements |
| Edge Case Coverage | covered hidden/disabled/readonly elements / total such elements |
| Navigation Coverage | covered Link elements / total Link elements |
| Semantic Consistency | consistent matched elements / total matched elements |

TQS는 위 7개 지표의 가중 평균이며, 기본 가중치는 `lib/metricWeights.ts`에서 단순 평균(각 1/7)으로
설정되어 있습니다. 전문가 가중치나 회귀 기반 가중치로 교체하려면 이 파일만 수정하면 됩니다.

## 알려진 제약 / 향후 과제

- 로그인이 필요한 페이지는 지원하지 않습니다.
- Ablation Study(서브모듈 On/Off 배치 실행) 자동화는 아직 없습니다. `Run.filterConfig`에
  각 실행에서 어떤 서브모듈(Gap Detector/Validation Augmenter/Edge Case Augmenter/
  Consistency Checker)이 켜져 있었는지는 기록되므로, 이후 배치 실행 스크립트를 얹기 용이합니다.
- 다중 페이지(Multi-page navigation flow) 테스트 케이스 생성은 지원하지 않습니다.
- TQS 가중치는 현재 단순 평균이며, 전문가 설문/회귀 기반 자동 산출은 향후 과제입니다.
- 뮤테이션 테스팅 연계 결함 탐지력 검증은 범위 밖입니다.
