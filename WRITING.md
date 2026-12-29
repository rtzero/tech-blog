# 글쓰기 규칙

rtzero 개발노트의 모든 글은 이 규칙을 따릅니다. 독자는 실무에서 해법을 찾는 개발자입니다.

## 문체와 분량

- 한국어 `~합니다`체로 씁니다. 제목과 표, 체크리스트에서는 명사형으로 끝내도 됩니다.
- 본문은 한글 기준 2,000~5,000자 정도로 씁니다.
- 한 글에서 한 가지 주제만 다룹니다.
- 긴 대시, 과장된 수식어, 근거 없는 단정은 쓰지 않습니다.

## 주제 비율

이 블로그는 Game과 AI 글이 절반 이상이 되게 유지합니다. 주제를 고르기 전에 다음 순서로 셉니다.

1. `src/content/blog/`에서 `sample: true`가 없는 글을 `pubDate`가 최신인 순서로 9편까지 고릅니다.
2. 여기에 새 글 1편을 더해 최대 10편으로 봅니다.
3. 새 글을 다른 카테고리로 썼을 때 `game`과 `ai` 글이 합쳐서 50% 미만이 되면 `game`이나 `ai` 주제를 고릅니다.

예를 들어 게시된 글이 없으면 첫 글은 Game이나 AI입니다. 최근 9편 중 5편이 Game이나 AI면 다른 카테고리도 고를 수 있고, 4편이면 고를 수 없습니다.

사용자가 다음 글로 지정한 주제(`priority: next`)는 이 비율보다 먼저 고릅니다. `npm run topics -- pick`이 이 규칙대로 계산합니다.

## 제목

`[기술명] 주제 (세부 항목)` 형식을 씁니다. 세부 항목은 필요할 때만 붙입니다.

예: `[SQLite] 중복 데이터를 한 번에 처리하는 UPSERT (DO UPDATE vs DO NOTHING)`

## 본문 구성

소제목은 `## 1. 제목`처럼 번호를 붙인 `##`로 씁니다. 글 제목은 페이지가 표시하므로 본문에 `#` 제목을 쓰지 않습니다.

1. 개요: 인용문(`> **한 줄 요약:**`)으로 핵심을 적습니다.
2. 비교표나 전체 구조: 표나 텍스트 도식으로 보여 줍니다.
3. 본문 절: 코드 예제와 실행 결과, 설명을 함께 둡니다.
4. 자주 하는 실수나 실무 주의점
5. 체크리스트: `- [ ]` 형식으로 정리합니다.

주의할 점은 본문 중간에 `> **주의:**`로 표시합니다. GitHub 전용 `[!NOTE]` 문법과 HTML 태그는 쓰지 않습니다. 기준 버전과 참고 자료는 frontmatter에서 자동으로 표시되므로 본문 끝에 되풀이하지 않습니다.

## 코드

- 코드 블록에는 언어 이름을 붙입니다. 실행 결과는 `text` 블록으로 적습니다.
- 예제는 가능한 한 직접 실행하고 결과를 그대로 옮깁니다. 실행하지 못한 코드는 본문과 PR에 그 사실을 밝힙니다.
- 기준이 된 버전을 `version`에 적습니다. 버전이 없는 주제라면 `공식 문서 2026-12 기준`처럼 확인 시점을 적습니다.

## Unreal 글

- Unreal Engine 5.8을 기준으로 쓰고, 공식 문서도 5.8을 선택해 확인합니다. `version`에는 `Unreal Engine 5.8`처럼 확인한 버전을 적습니다.
- 5.8 문서에서 확인하지 못한 내용은 본문에 그렇게 밝힙니다.
- Experimental이나 Beta 기능은 그 상태를 적습니다. 릴리스 노트와 기능 문서의 표기가 다르면 둘 다 적습니다.
- 독자에게 도움이 되면 `UE4와 다른 점`을 짧게 덧붙입니다.
- Unreal에서 컴파일하지 않은 코드는 코드 블록 바로 앞에 `> **주의:** 이 코드는 Unreal에서 컴파일하지 않았습니다.`라고 적습니다. PR에도 표시하고, 시험한 코드처럼 쓰지 않습니다.
- 핵심 알고리즘은 가능하면 엔진 없이 실행되는 표준 C++ 예제로 만들어 결과를 보여 줍니다.

## AI 글

AI 글을 쓰거나 AI 글감을 찾을 때는 항상 OpenAI, Anthropic(Claude), Google(Gemini)의 공식 자료를 확인합니다. 아래는 찾기 시작할 주소입니다. 글에는 이 목록 대신 내용을 확인한 문서를 링크합니다.

| 회사 | 자료 | 주소 |
| --- | --- | --- |
| OpenAI | 공식 글 | https://openai.com/news/ |
| OpenAI | API 문서와 변경 기록 | https://developers.openai.com/api/docs/changelog |
| Anthropic | 공식 글 | https://www.anthropic.com/news |
| Anthropic | 기술 글 | https://www.anthropic.com/engineering |
| Anthropic | Claude 플랫폼 문서와 변경 기록 | https://platform.claude.com/docs/en/release-notes/overview |
| Anthropic | Claude Code 문서 | https://code.claude.com/docs/en/overview |
| Google | Gemini 공식 글 | https://blog.google/products-and-platforms/products/gemini/ |
| Google | Google DeepMind 공식 글 | https://deepmind.google/blog/ |
| Google | Gemini API 문서 | https://aistudio.google.com/docs |
| Google | Gemini API 변경 기록 | https://aistudio.google.com/docs/changelog |

Gemini 공식 글 페이지에서 목록이 보이지 않으면 [RSS](https://blog.google/products-and-platforms/products/gemini/rss/)로 확인합니다.

- 주제가 다른 회사나 기술이면 그쪽의 공식 자료, 표준, 논문도 확인합니다.
- 세 회사의 자료는 항상 확인하되, 주제와 상관없으면 링크하지 않습니다.
- 기능, 가격, 사용법은 공식 문서에서 확인하고 그 문서를 링크합니다.
- 회사가 발표한 성능 수치는 `Anthropic 자사 발표 기준`처럼 누가 발표했는지 본문에 밝힙니다.
- Reddit, Hacker News 같은 커뮤니티 글은 자동으로 모으지 않고 근거로 쓰지 않습니다.

## Frontmatter

파일 이름은 `src/content/blog/<topicKey>.md`입니다.

| 항목 | 필수 | 규칙 |
| --- | --- | --- |
| `title` | 예 | 위의 제목 형식 |
| `description` | 예 | 한두 문장 요약 |
| `pubDate` | 예 | `YYYY-MM-DD`, 한국 시간 기준 |
| `updatedDate` | 아니요 | 글을 고쳤을 때만 |
| `category` | 예 | `config/categories.json`의 `id` |
| `subcategory` | 아니요 | 기술 이름. 영문 소문자, 숫자, 하이픈. 예: `postgresql` |
| `tags` | 예 | 3~6개. 한글과 영문 기술명을 섞습니다. `#`은 붙이지 않고 띄어쓰기는 하이픈으로 바꿉니다 |
| `topicKey` | 예 | 고유한 영문 소문자 하이픈 키. 예: `sqlite-upsert` |
| `version` | 예 | 기준 버전. 따옴표로 감쌉니다 |
| `sources` | 예 | 참고한 문서 목록. 항목은 아래 '출처와 링크'를 따릅니다 |
| `sample` | 아니요 | 샘플 글에만 `true`. 일반 글에는 넣지 않습니다 |

태그는 한글, 영문, 숫자와 `+ . _ -`만 씁니다. 이미 쓰인 태그와 `subcategory`가 있으면 같은 표기를 재사용합니다.

## 출처와 링크

모든 글에는 독자가 눌러 볼 수 있는 1차 자료 링크를 넣습니다. 공식 문서, 릴리스 노트, 표준, 논문, 공식 저장소를 우선합니다. Unreal 글은 Epic 공식 문서를 먼저 찾고 하나 이상 넣습니다.

`sources`에 적은 문서는 글 끝의 '참고 자료'에 자동으로 표시됩니다.

```yaml
sources:
  - title: Remote Procedure Calls in Unreal Engine
    url: https://dev.epicgames.com/documentation/en-us/unreal-engine/remote-procedure-calls-in-unreal-engine?application_version=5.8
    publisher: Epic Games
    version: "Unreal Engine 5.8"
    checkedAt: 2026-12-29
```

| 항목 | 필수 | 규칙 |
| --- | --- | --- |
| `title` | 예 | 문서에 적힌 제목 |
| `url` | 예 | 버전을 고를 수 있는 문서는 확인한 버전의 주소. Epic 문서는 `?application_version=5.8`을 붙입니다 |
| `publisher` | 예 | 문서를 낸 곳. 예: `Epic Games` |
| `version` | 아니요 | 문서에 버전이 있을 때만. 따옴표로 감쌉니다 |
| `checkedAt` | 예 | 문서를 직접 열어 확인한 날짜. `YYYY-MM-DD`, 한국 시간 기준 |

본문에서는 문서가 뒷받침하는 설명 바로 옆에 같은 주소를 링크합니다. 링크 글자는 `여기`나 주소 대신 내용을 알 수 있는 말로 씁니다.

예: `Server RPC에는 [WithValidation으로 검증 함수](https://dev.epicgames.com/documentation/en-us/unreal-engine/remote-procedure-calls-in-unreal-engine?application_version=5.8)를 붙일 수 있습니다.`

- `sources`의 문서는 모두 본문에서 한 번 이상 링크하고, 본문의 외부 링크는 모두 `sources`에 넣습니다. 같은 문서의 특정 절은 주소 뒤에 `#절-이름`을 붙여 링크해도 됩니다. `npm run build`가 이 규칙을 검사합니다.
- 실제로 열어 내용을 확인한 문서만 링크합니다. 주소를 추측해 만들지 않습니다. 페이지가 열려도 제목과 버전, 내용이 맞는지 봅니다.
- 자동 접속이 막혀 열지 못한 문서는 글에 넣지 않고 PR 본문에 따로 적습니다.
- 문서의 문장을 길게 옮기지 않고 요약한 뒤 링크합니다.
- 수치와 버전은 출처에서 확인한 값만 씁니다.

## 금지 사항

- 출처 없는 수치와 성능 비교
- 다른 글의 문장이나 이미지를 그대로 옮기기
- 겪지 않은 경험을 사실처럼 쓰기. 사용자가 직접 적어 준 경험만 씁니다
- 실제 키, 토큰, 비공개 프로젝트의 코드, 회사 정보, 개인 정보
- 보안상 위험한 설정을 경고 없이 권하기
