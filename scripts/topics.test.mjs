import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { stringify } from 'yaml';
import { changes, createStore, pickTopic, planRefill, runCommand, validateTopics } from './topics.mjs';

const topic = (topicKey, overrides = {}) => ({
  topicKey,
  title: `[Test] ${topicKey}`,
  category: 'game',
  priority: 'medium',
  status: 'approved',
  ...overrides,
});
const post = (topicKey, category, day) => ({ topicKey, category, pubDate: `2026-01-${String(day).padStart(2, '0')}` });
const pickKey = (topics, posts = []) => pickTopic(topics, posts)?.topicKey;

test('승인되고 아직 글이 없는 주제만 고른다', () => {
  const topics = [
    topic('proposed', { status: 'proposed' }),
    topic('drafted', { status: 'drafted' }),
    topic('published', { priority: 'high' }),
    topic('ready', { priority: 'low' }),
  ];
  assert.equal(pickKey(topics, [{ ...post('published', 'db', 1), sample: true }]), 'ready');
});

test('Game과 AI 비율을 지키고 우선순위 순서로 고른다', () => {
  const topics = [topic('db', { category: 'db', priority: 'high' }), topic('low', { priority: 'low' }), topic('mid')];
  assert.equal(pickKey(topics), 'mid');
  assert.equal(pickKey(topics, [post('a', 'game', 1)]), 'db');
  const recent = (mainCount) => Array.from({ length: 9 }, (_, i) => post(`p${i}`, i < mainCount ? 'ai' : 'infra', i + 1));
  assert.equal(pickKey(topics, recent(4)), 'mid');
  assert.equal(pickKey(topics, recent(5)), 'db');
});

test('우선순위가 같으면 직전 글과 다른 카테고리를 고른다', () => {
  const topics = [topic('game'), topic('ai', { category: 'ai' })];
  assert.equal(pickKey(topics), 'game');
  assert.equal(pickKey(topics, [post('last', 'game', 1)]), 'ai');
});

test('next로 지정한 주제는 비율보다 먼저 고른다', () => {
  assert.equal(pickKey([topic('game', { priority: 'high' }), topic('db', { category: 'db', priority: 'next' })]), 'db');
});

test('승인된 주제가 4개 이하이고 기다리는 후보가 없을 때만 보충한다', () => {
  const approved = (count) => Array.from({ length: count }, (_, i) => topic(`t${i}`));
  const count = (topics, posts = []) => planRefill(topics, posts).count;
  assert.equal(count(approved(5)), 0);
  assert.equal(count(approved(4)), 3);
  assert.equal(count([]), 3);
  assert.equal(count(approved(5), [post('t0', 'game', 1)]), 3);
  assert.equal(count([...approved(4), topic('drafted', { status: 'drafted' }), topic('skipped', { status: 'skipped' })]), 3);
  assert.equal(count([...approved(4), topic('waiting', { status: 'proposed', category: 'db' })]), 0);
});

test('보충한 뒤에도 Game과 AI가 절반 이상이 되게 한다', () => {
  const needed = (mainCount, otherCount) =>
    planRefill(
      [
        ...Array.from({ length: mainCount }, (_, i) => topic(`m${i}`, { category: i % 2 ? 'ai' : 'game' })),
        ...Array.from({ length: otherCount }, (_, i) => topic(`o${i}`, { category: 'db' })),
      ],
      [],
    ).mainNeeded;
  assert.equal(needed(4, 0), 2);
  assert.equal(needed(2, 2), 2);
  assert.equal(needed(1, 3), 3);
  assert.equal(needed(0, 4), 3);
});

test('형식이 잘못된 목록을 찾는다', () => {
  const errors = validateTopics([topic('a'), topic('a', { status: 'done', category: 'none', extra: 1 })], ['game']).join('\n');
  for (const expected of [/중복/, /status/, /카테고리 none/, /extra/]) assert.match(errors, expected);
});

let dir;
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const list = (clone) => runCommand(['list'], createStore(join(dir, clone)));

function writeTopics(cwd, topics) {
  writeFileSync(join(cwd, 'topics.yaml'), stringify({ topics }));
  git(cwd, 'add', '.');
  git(cwd, 'commit', '-qm', 'Set topics');
  git(cwd, 'push', '-q', 'origin', 'HEAD:refs/heads/topics');
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'topics-test-'));
  git(dir, 'init', '-q', '--bare', '-b', 'main', 'remote.git');
  for (const clone of ['a', 'b']) {
    git(dir, 'clone', '-q', 'remote.git', clone);
    git(join(dir, clone), 'config', 'user.name', 'Test');
    git(join(dir, clone), 'config', 'user.email', 'test@example.com');
    git(join(dir, clone), 'config', 'commit.gpgsign', 'false');
    git(join(dir, clone), 'config', 'core.hooksPath', '/dev/null');
  }
  const a = join(dir, 'a');
  git(a, 'checkout', '-qB', 'main');
  mkdirSync(join(a, 'config'));
  mkdirSync(join(a, 'src/content/blog'), { recursive: true });
  writeFileSync(join(a, 'config/categories.json'), JSON.stringify([{ id: 'game' }, { id: 'ai' }, { id: 'db' }]));
  writeFileSync(join(a, 'src/content/blog/published.md'), '---\npubDate: 2026-01-01\ncategory: ai\n---\n');
  git(a, 'add', '.');
  git(a, 'commit', '-qm', 'Init');
  git(a, 'push', '-q', 'origin', 'main');
  git(a, 'checkout', '-q', '--orphan', 'topics');
  git(a, 'rm', '-rqf', '.');
  writeTopics(a, [topic('one'), topic('two', { priority: 'low' })]);
  git(a, 'checkout', '-q', 'main');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

test('추가, 변경, 다음 글 지정을 바로 반영하고 작업 폴더는 건드리지 않는다', () => {
  const store = createStore(join(dir, 'a'));
  const input = join(dir, 'new.yaml');
  writeFileSync(input, stringify([{ topicKey: 'found', title: '찾은 글감', category: 'db', note: '메모' }]));
  runCommand(['add', input], store);
  assert.match(list('b'), /^proposed\tmedium\tdb\tfound/m);
  assert.throws(() => runCommand(['next', 'found'], store), /approved가 아니라 proposed/);
  runCommand(['set', 'found', 'status=approved', 'note='], store);
  runCommand(['next', 'found'], store);
  assert.match(runCommand(['pick'], createStore(join(dir, 'b'))), /^found/);
  runCommand(['next', 'two'], store);
  assert.match(runCommand(['pick'], store), /^two/);
  assert.equal(git(join(dir, 'a'), 'status', '--porcelain'), '');
  assert.equal(git(join(dir, 'a'), 'worktree', 'list').split('\n').length, 1);
});

test('보충할 때를 알려 주고 후보를 넣으면 멈춘다', () => {
  const store = createStore(join(dir, 'a'));
  assert.match(runCommand(['refill'], store), /승인된 주제 2개, 승인을 기다리는 후보 0개\n새 후보 3개를 추가하세요\. 그중 2개 이상/);
  const input = join(dir, 'new.yaml');
  writeFileSync(input, stringify([{ topicKey: 'found', title: '찾은 글감', category: 'ai', note: '한 줄 설명' }]));
  runCommand(['add', input], store);
  assert.match(runCommand(['refill'], store), /후보 1개\n새 후보를 추가하지 않습니다\.\nfound \[ai, medium\]\n찾은 글감\n한 줄 설명$/);
});

test('이미 있는 주제와 게시된 글은 다시 넣거나 승인하지 않는다', () => {
  const store = createStore(join(dir, 'a'));
  const input = join(dir, 'new.yaml');
  for (const topicKey of ['one', 'published']) {
    writeFileSync(input, stringify([{ topicKey, title: '중복', category: 'ai' }]));
    assert.throws(() => runCommand(['add', input], store), /이미 있습니다/);
  }
  assert.throws(() => runCommand(['set', 'one', 'category=none'], store), /없는 카테고리/);
  assert.doesNotMatch(list('b'), /none/);
});

test('초안을 시작한 주제는 다시 뽑히지 않는다', () => {
  const run = (clone) => runCommand(['claim'], createStore(join(dir, clone)));
  assert.match(run('a'), /one/);
  assert.match(run('b'), /two/);
  assert.throws(() => run('a'), /승인된 주제가 없습니다/);
});

test('다른 에이전트가 먼저 push하면 최신 목록에 다시 적용한다', () => {
  let interrupted = false;
  const change = changes.set('one', { priority: 'high' });
  createStore(join(dir, 'a')).update((doc, state) => {
    if (!interrupted) {
      interrupted = true;
      runCommand(['set', 'two', 'note=먼저 반영'], createStore(join(dir, 'b')));
    }
    return change(doc, state);
  });
  const { topics } = createStore(join(dir, 'b')).read();
  assert.equal(topics[0].priority, 'high');
  assert.equal(topics[1].note, '먼저 반영');
  assert.equal(git(join(dir, 'a'), 'rev-list', '--count', 'origin/topics'), '3');
});
