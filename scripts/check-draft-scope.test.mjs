import assert from 'node:assert/strict';
import { test } from 'node:test';
import { disallowedFiles } from './check-draft-scope.mjs';

test('글과 주제 목록만 허용한다', () => {
  assert.deepEqual(disallowedFiles(['topics.yaml', 'src/content/blog/a-b.md']), []);
});

test('설정과 워크플로 변경은 막는다', () => {
  const files = ['.github/workflows/deploy.yml', 'cloudflare.config.ts', 'src/content/blog/a/b.md'];
  assert.deepEqual(disallowedFiles(files), files);
});
