import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { checkContent } from './check-content.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
let root;

function writePost(file, overrides = {}) {
  const [category] = JSON.parse(readFileSync(join(root, 'config/categories.json'), 'utf8'));
  const frontmatter = {
    title: '[Test] 테스트 글',
    description: '테스트용 글입니다.',
    pubDate: '2026-01-01',
    category: category.id,
    tags: ['test'],
    topicKey: file.replace(/\.md$/, ''),
    version: 'Test 1.0',
    sources: [{ title: '공식 문서', url: 'https://example.com/' }],
    ...overrides,
  };
  writeFileSync(join(root, 'src/content/blog', file), `---\n${stringify(frontmatter)}---\n\n본문입니다.\n`);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'tech-blog-'));
  cpSync(join(repo, 'config'), join(root, 'config'), { recursive: true });
  cpSync(join(repo, '.pages.yml'), join(root, '.pages.yml'));
  writeFileSync(join(root, 'topics.yaml'), 'topics: []\n');
  mkdirSync(join(root, 'src/content/blog'), { recursive: true });
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

test('올바른 글은 통과한다', () => {
  writePost('first-topic.md');
  writePost('second-topic.md');
  assert.deepEqual(checkContent(root).errors, []);
});

test('topicKey가 중복되면 실패한다', () => {
  writePost('same-topic.md');
  writePost('other-file.md', { topicKey: 'same-topic' });
  const { errors } = checkContent(root);
  assert.ok(errors.some((error) => error.includes('topicKey "same-topic"가 중복됩니다')));
});

test('필수 항목이 빠지면 실패한다', () => {
  writePost('missing-version.md', { version: '' });
  const { errors } = checkContent(root);
  assert.ok(errors.some((error) => error.includes('version')));
});

test('topics.yaml 안에서 topicKey가 중복되면 실패한다', () => {
  const [category] = JSON.parse(readFileSync(join(root, 'config/categories.json'), 'utf8'));
  const topic = { topicKey: 'dup', title: '주제', category: category.id, priority: 'low', status: 'proposed' };
  writeFileSync(join(root, 'topics.yaml'), stringify({ topics: [topic, topic] }));
  const { errors } = checkContent(root);
  assert.ok(errors.some((error) => error.includes('topics.yaml: topicKey "dup"가 중복됩니다')));
});
