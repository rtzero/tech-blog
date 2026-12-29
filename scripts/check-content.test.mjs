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

const source = { title: '공식 문서', url: 'https://example.com/docs', publisher: '예시 재단', checkedAt: '2026-01-01' };
const linkedBody = `본문입니다. [공식 문서](${source.url})`;

function writePost(file, overrides = {}, body = linkedBody) {
  const [category] = JSON.parse(readFileSync(join(root, 'config/categories.json'), 'utf8'));
  const frontmatter = {
    title: '[Test] 테스트 글',
    description: '테스트용 글입니다.',
    pubDate: '2026-01-01',
    category: category.id,
    tags: ['test'],
    topicKey: file.replace(/\.md$/, ''),
    version: 'Test 1.0',
    sources: [source],
    ...overrides,
  };
  writeFileSync(join(root, 'src/content/blog', file), `---\n${stringify(frontmatter)}---\n\n${body}\n`);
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

function sourceErrors(overrides, body) {
  writePost('sources.md', overrides, body);
  return checkContent(root).errors.join('\n');
}

test('sources가 없거나 비어 있으면 실패한다', () => {
  assert.match(sourceErrors({ sources: [] }), /필수 항목 sources/);
  assert.match(sourceErrors({ sources: undefined }), /필수 항목 sources/);
});

test('참고 자료에 발행처나 확인한 날짜가 없으면 실패한다', () => {
  const errors = sourceErrors({ sources: [{ title: source.title, url: source.url }] });
  assert.match(errors, /publisher/);
  assert.match(errors, /checkedAt/);
});

test('참고 자료를 본문에서 링크하지 않으면 실패한다', () => {
  assert.match(sourceErrors({}, '본문입니다.'), /본문의 해당 설명 옆에도/);
});

test('코드 안의 주소는 본문 링크로 보지 않는다', () => {
  assert.match(sourceErrors({}, `\`${source.url}\`\n\n\`\`\`bash\ncurl ${source.url}\n\`\`\``), /본문의 해당 설명 옆에도/);
  assert.equal(sourceErrors({}, `${linkedBody}\n\n\`\`\`bash\ncurl https://api.example.com/\n\`\`\``), '');
});

test('본문의 외부 링크가 sources에 없으면 실패한다', () => {
  assert.match(sourceErrors({}, `${linkedBody} [다른 글](https://other.example.com/)`), /other\.example\.com\/이\(가\) sources에 없습니다/);
});

test('같은 문서의 다른 절과 괄호가 든 주소를 링크할 수 있다', () => {
  assert.equal(sourceErrors({}, `[\`2절\`](${source.url}#section-2)`), '');
  const url = 'https://example.com/a_(b)';
  assert.equal(sourceErrors({ sources: [{ ...source, url }] }, `설명입니다([문서](${url})).`), '');
});

test('Unreal 글에는 Epic 공식 문서가 있어야 한다', () => {
  const title = '[Unreal] 테스트';
  assert.match(sourceErrors({ title }), /Epic 공식 문서/);
  const url = 'https://dev.epicgames.com/documentation/en-us/unreal-engine/example?application_version=5.8';
  assert.equal(sourceErrors({ title, sources: [{ ...source, url }] }, `[문서](${url})`), '');
});
