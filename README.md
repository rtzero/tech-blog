# rtzero 개발노트

[rtzero 개발노트](https://devnote.rtzero.net)는 Astro로 만든 정적 기술 블로그입니다. 저장소는 `rtzero/tech-blog`입니다. 글은 `src/content/blog/`의 Markdown 파일이고, `main`에 병합하면 GitHub Actions가 Cloudflare Workers에 배포합니다.

## 시작하기

Node.js 22.23.4 이상이 필요합니다. CI는 Node.js 24를 씁니다.

```bash
npm ci
npm run dev
```

배포 전에는 다음을 확인합니다.

```bash
npm test
npm run build
npx cf deploy ./dist --dry-run
```

## 기본 설정 바꾸기

| 바꿀 내용 | 위치 |
| --- | --- |
| 블로그 이름, 사이트 주소, 설명, 검색 도구 인증 값 | `config/site.json` |
| 카테고리 | `config/categories.json` |
| 글감 후보 | [`topics` 브랜치의 `topics.yaml`](https://github.com/rtzero/tech-blog/blob/topics/topics.yaml) |
| 글쓰기 규칙 | `WRITING.md` |
| Cloudflare Worker 이름 | `cloudflare.config.ts`, `scripts/setup-deploy.mjs` |

사이트맵, RSS, `robots.txt`는 모두 `config/site.json`의 주소를 씁니다. 주소를 바꾸면 `.pages.yml`의 `settings.site.url`도 함께 바꾸고, 빌드한 뒤 `npx.cmd cf auth login`, `npx.cmd cf deploy ./dist --mode setup`, `npx.cmd cf auth logout`을 한 번 실행해 새 도메인을 연결합니다.

## 글 올리기

1. 에이전트에게 글감 추가, 승인, 순서 변경을 요청합니다. `topics` 브랜치에 PR 없이 바로 반영됩니다.
2. 매주 월요일 오전 9시(한국 시간)에 에이전트가 `AGENTS.md`와 `WRITING.md`에 따라 `[초안]` PR을 엽니다. 승인된 주제가 4개 이하로 남으면 새 후보 3개를 `topics` 브랜치에 넣고 PR 본문에 알립니다. 후보는 에이전트에게 승인한다고 말해야 글로 씁니다.
3. 검토한 뒤 에이전트에게 그 PR을 병합하라고 하거나 GitHub에서 직접 병합하면 배포됩니다.

`src/content/blog/sqlite-upsert.md`는 형식을 보여 주는 샘플입니다. 사이트에는 표시되지만 검색 엔진과 RSS에서는 빠집니다. 실제 글이 생기면 지우거나 `sample` 값을 없애 정식으로 게시합니다.

## Pages CMS로 편집하기

1. [Pages CMS](https://app.pagescms.org/github/rtzero/tech-blog)에 GitHub로 로그인하고 Pages CMS 앱을 `rtzero/tech-blog`에만 설치합니다.
2. 화면 위쪽에서 초안 PR의 브랜치를 고릅니다.
3. 글을 고치고 저장하면 그 브랜치에 커밋됩니다.

에이전트가 초안을 다시 고칠 때 Pages CMS에서 저장한 커밋을 덮어쓰지 않도록, 추가 수정은 최신 브랜치에서 하게 합니다.

## 배포 준비

처음 한 번만 내 컴퓨터에서 실행합니다. Windows PowerShell 기준입니다.

```powershell
gh auth login --hostname github.com --git-protocol https --web --scopes workflow
npm.cmd ci
npm.cmd run build
npx.cmd cf auth login --force   # Account API Token Provisioning을 켭니다.
npm.cmd run setup:deploy
npx.cmd cf auth logout
```

`setup:deploy`는 `tech-blog` Worker를 만들고 `devnote.rtzero.net`을 연결합니다. 이 Worker만 고칠 수 있는 토큰을 GitHub `production` 환경 시크릿에 저장하고, `main`에는 `protect-main` 규칙을 만들어 최신 `main`을 합친 상태에서 `check`를 통과한 PR만 병합되게 합니다. 직접 push, force push, 삭제는 막고 관리자도 우회할 수 없습니다. `protect-main`이 이미 있으면 바꾸지 않습니다.

이후 배포는 GitHub Actions가 맡습니다. 설정 마지막에 켜는 `DEPLOY_ENABLED` 저장소 변수가 `true`일 때만 배포합니다.
