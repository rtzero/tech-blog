# 에이전트 지침

rtzero 개발노트(https://devnote.rtzero.net)는 `rtzero/tech-blog` 저장소에서 Markdown으로 글을 관리하는 Astro 정적 블로그입니다. 빌드한 `dist`를 Cloudflare Workers로 배포합니다.

## 명령

```bash
npm ci
npm run dev           # 로컬 개발 서버
npm test              # 검사 스크립트 테스트
npm run build         # 콘텐츠 검사, 빌드, 내부 링크 검사
npx cf deploy ./dist --dry-run
```

## 주요 파일

| 경로 | 역할 |
| --- | --- |
| `config/site.json` | 블로그 이름, 주소, 설명, 검색 도구 인증 값 |
| `config/categories.json` | 카테고리 목록 |
| `WRITING.md` | 글쓰기 규칙 |
| `topics.yaml` | 글감 후보와 상태 |
| `src/content/blog/` | 글 |
| `src/content.config.ts` | 글 frontmatter 스키마 |
| `.pages.yml` | Pages CMS 편집 화면 설정 |
| `cloudflare.config.ts` | Cloudflare Worker 설정 |
| `.github/workflows/` | PR 검사와 배포 |
| `scripts/setup-deploy.mjs` | 처음 한 번 실행하는 배포 설정 |
| `.cursor/environment.json` | 클라우드 에이전트 환경 설정 |

## 초안 작성 절차

예약 실행은 매주 월요일 오전 9시(한국 시간)이며 한 번에 초안 1편을 만듭니다.

1. 제목이 `[초안]`으로 시작하는 열린 PR이 있으면 새 글을 만들지 않고 끝냅니다.
2. `WRITING.md`, `topics.yaml`, `src/content/blog/`의 모든 글을 읽습니다.
3. `WRITING.md`의 '주제 비율'에 따라 이번 글에 쓸 수 있는 카테고리를 정합니다. 그 안에서 `status: approved`이고 `priority`가 가장 높은 주제를 고릅니다. 우선순위가 같을 때만 직전 글과 다른 카테고리를 고릅니다.
4. 승인된 Game과 AI 주제가 모두 떨어지면 다른 카테고리로 채우지 않습니다. 글을 쓰는 대신 Game과 AI의 새 후보 3개를 공식 문서와 릴리스 노트에서 찾아 `status: proposed`로 추가하는 PR만 엽니다. 이런 제안 PR이 이미 열려 있으면 새로 열지 않고 끝냅니다.
5. 기존 글과 제목이나 내용이 겹치면 새 글 대신 기존 글을 고치는 PR을 엽니다.
6. 공식 문서를 직접 열어 현재 버전과 내용을 확인하고 예제 코드를 직접 실행합니다. 확인한 문서는 `WRITING.md`의 '출처와 링크'에 따라 본문과 `sources`에 넣습니다. Unreal 글은 `WRITING.md`의 'Unreal 글'도 따릅니다.
7. `src/content/blog/<topicKey>.md`를 만들고, 같은 커밋에서 해당 주제의 `status`를 `done`으로 바꿉니다.
8. `npm test`와 `npm run build`를 실행합니다.
9. 제목 앞에 `[초안]`을 붙여 PR을 엽니다.

PR 본문에는 다음을 적습니다.

- 주제 선정 이유와 최근 10편 중 Game과 AI 글의 수(새 글 포함)
- 참고 자료와 각 문서에서 확인한 내용
- 열지 못한 문서. 주소와 이유(접속 차단, 시간 초과 등)를 적습니다. 없으면 `없음`이라고 적습니다.
- 실행해 본 코드와 결과
- 검증하지 못한 부분. Unreal에서 컴파일하지 않은 코드는 `Unreal에서 컴파일하지 않음`이라고 따로 표시합니다.
- 사용자가 채울 자리. 다음 문구를 그대로 넣습니다.

```markdown
## 경험 추가 (선택)

<!-- 글에 넣고 싶은 경험이나 의견을 여기에 적어 주세요. 공개되는 곳이므로 비공개 코드와 회사 정보는 적지 않습니다. -->
```

`topics.yaml`의 `note`나 PR의 이 자리에 사용자가 적은 경험이 있으면 그 범위에서만 글에 반영합니다.

## 지킬 것

- 초안 PR에서 바꿀 수 있는 파일은 `src/content/blog/`의 글, `topics.yaml`, `public/uploads/`의 이미지뿐입니다. PR 검사가 다른 파일 변경을 막습니다.
- `sample: true`가 붙은 글은 형식 예시입니다. 새 글에는 `sample`을 넣지 않습니다.
- 사용자가 겪은 일처럼 지어 쓰거나 사용자의 일과 프로젝트를 추측해 적지 않습니다. 글, PR, 커밋 메시지는 모두 공개됩니다.
- 비공개 프로젝트의 코드나 회사 정보를 요청하거나 적지 않습니다.
- 열어서 내용을 확인하지 않은 문서는 링크하지 않고, 주소를 추측해 만들지 않습니다.
- 충분한 근거를 찾지 못하면 글을 만들지 않습니다.
- PR을 직접 병합하거나 `main`에 push하지 않습니다.
- 제안된 주제를 스스로 승인하지 않습니다.
- 관리 지침, 워크플로, 배포 설정은 사용자가 요청했을 때만 바꿉니다.
- 키, 토큰, 인증 정보를 저장소에 두지 않습니다. 예약 실행에서는 `npm run setup:deploy`를 실행하지 않습니다.

## 개발 참고

- frontmatter 항목을 바꿀 때는 `src/content.config.ts`, `scripts/check-content.mjs`, `.pages.yml`, `WRITING.md`를 함께 고칩니다.
- 내부 링크는 `/tags/`처럼 `/`로 끝냅니다.
- Astro 문서는 https://docs.astro.build 를 참고합니다.
