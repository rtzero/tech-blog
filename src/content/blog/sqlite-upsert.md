---
title: "[SQLite] 중복 데이터를 한 번에 처리하는 UPSERT (DO UPDATE vs DO NOTHING)"
description: INSERT와 ON CONFLICT를 함께 써서 같은 키의 데이터가 있으면 갱신하고 없으면 새로 넣는 방법을 정리합니다.
pubDate: 2026-12-29
category: db
subcategory: sqlite
tags: [SQLite, 업서트, ON-CONFLICT, 데이터-적재, SQL]
topicKey: sqlite-upsert
version: "SQLite 3.45.1"
sources:
  - title: UPSERT
    url: https://www.sqlite.org/lang_upsert.html
    publisher: SQLite
    checkedAt: 2026-12-29
  - title: The ON CONFLICT Clause
    url: https://www.sqlite.org/lang_conflict.html
    publisher: SQLite
    checkedAt: 2026-12-29
sample: true
---

## 1. 개요

> **한 줄 요약:** `INSERT ... ON CONFLICT`를 쓰면 조회 없이 한 문장으로 삽입과 갱신을 함께 처리할 수 있습니다.

SQLite는 [3.24.0 버전부터 UPSERT 문법](https://www.sqlite.org/lang_upsert.html#history)을 지원합니다. 같은 키의 행이 이미 있을 때 무엇을 할지 문장 안에 적어 둡니다. 아래 예제는 모두 `sqlite3 :memory:`로 실행해 결과를 확인했습니다.

| 방식 | 기존 행이 있을 때 | 어울리는 경우 |
| --- | --- | --- |
| `ON CONFLICT ... DO UPDATE` | 지정한 열만 갱신합니다 | 조회수 누적, 설정 갱신 |
| `ON CONFLICT ... DO NOTHING` | 아무것도 하지 않습니다 | 중복을 무시하는 적재 |
| `INSERT OR REPLACE` | 기존 행을 지우고 새로 넣습니다 | 행 전체를 교체해도 될 때 |

## 2. DO UPDATE로 값 누적하기

페이지별 조회수를 저장하는 테이블을 만듭니다.

```sql
CREATE TABLE page_views (
  path  TEXT PRIMARY KEY,
  views INTEGER NOT NULL
);
```

같은 경로를 두 번 넣으면 첫 번째에는 새 행이 생기고 두 번째에는 `views`가 1 늘어납니다.

```sql
INSERT INTO page_views (path, views) VALUES ('/home', 1)
ON CONFLICT(path) DO UPDATE SET views = views + 1;

INSERT INTO page_views (path, views) VALUES ('/home', 1)
ON CONFLICT(path) DO UPDATE SET views = views + 1;

SELECT * FROM page_views;
```

```text
/home|2
```

## 3. excluded로 조건부 갱신하기

[`excluded`](https://www.sqlite.org/lang_upsert.html)는 넣으려고 했던 새 값을 가리킵니다. `DO UPDATE` 뒤에 `WHERE`를 붙이면 기존 값보다 새로운 데이터만 반영할 수 있습니다.

```sql
CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
INSERT INTO settings VALUES ('theme', 'dark', 200);

INSERT INTO settings (key, value, updated_at) VALUES ('theme', 'light', 100)
ON CONFLICT(key) DO UPDATE
SET value = excluded.value, updated_at = excluded.updated_at
WHERE excluded.updated_at > settings.updated_at;

SELECT * FROM settings;
```

```text
theme|dark|200
```

`updated_at`이 100인 값은 기존 값 200보다 오래되어 반영되지 않았습니다.

## 4. DO NOTHING으로 중복 무시하기

```sql
CREATE TABLE tags (name TEXT PRIMARY KEY);
INSERT INTO tags VALUES ('sqlite');
INSERT INTO tags (name) VALUES ('sqlite') ON CONFLICT(name) DO NOTHING;
SELECT count(*) FROM tags;
```

```text
1
```

## 5. INSERT OR REPLACE와 다른 점

`INSERT OR REPLACE`는 [기존 행을 삭제한 뒤 새 행을 넣습니다](https://www.sqlite.org/lang_conflict.html). 그래서 지정하지 않은 열은 기본값으로 바뀌고 기본 키도 새로 생깁니다.

```sql
CREATE TABLE members (id INTEGER PRIMARY KEY, email TEXT UNIQUE, grade TEXT DEFAULT 'basic');
INSERT INTO members VALUES (1, 'a@example.com', 'gold');
INSERT OR REPLACE INTO members (email) VALUES ('a@example.com');
SELECT * FROM members;
```

```text
2|a@example.com|basic
```

> **주의:** 기존 행의 다른 열이나 ID를 유지해야 한다면 `INSERT OR REPLACE` 대신 `DO UPDATE`를 사용합니다.

## 6. 자주 하는 실수

- `ON CONFLICT`에 적은 열이 기본 키나 UNIQUE 제약이 아니면 오류가 납니다. 실행해 보면 `ON CONFLICT clause does not match any PRIMARY KEY or UNIQUE constraint`가 출력됩니다.
- `INSERT ... SELECT` 뒤에 UPSERT를 붙일 때는 파서가 `ON`을 조인 조건으로 읽지 않도록 [`WHERE true` 같은 조건](https://www.sqlite.org/lang_upsert.html#parsing_ambiguity)을 넣습니다.

## 7. 체크리스트

- [ ] 충돌 기준 열에 PRIMARY KEY나 UNIQUE 제약이 있는지 확인합니다.
- [ ] 새 값은 `excluded.` 접두사로 참조합니다.
- [ ] 오래된 데이터가 최신 데이터를 덮어쓰지 않도록 조건을 검토합니다.
- [ ] 사용하는 SQLite 버전이 3.24.0 이상인지 확인합니다.
