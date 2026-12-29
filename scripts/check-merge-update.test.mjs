import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { findChanges } from './check-merge-update.mjs';

const LINES = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`);
let cwd;
let approved;

const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const write = (file, changes = {}) =>
  writeFileSync(join(cwd, file), `${LINES.map((line, index) => changes[index + 1] ?? line).join('\n')}\n`);
const check = () => findChanges({ cwd, main: 'main', approved, head: 'pr' }).join('\n');

function commit(message) {
  git('add', '-A');
  git('commit', '-qm', message);
}

function commitOnMain(file, changes) {
  git('checkout', '-q', 'main');
  write(file, changes);
  commit('Update main');
  git('checkout', '-q', 'pr');
}

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'merge-update-'));
  git('init', '-q', '-b', 'main');
  for (const [key, value] of [['user.name', 'Test'], ['user.email', 'test@example.com'], ['commit.gpgsign', 'false'], ['core.hooksPath', '/dev/null']]) {
    git('config', key, value);
  }
  write('post.md');
  commit('Init');
  git('checkout', '-qb', 'pr');
  write('post.md', { 2: 'pr change' });
  commit('Change post');
  approved = git('rev-parse', 'HEAD');
});

afterEach(() => rmSync(cwd, { recursive: true, force: true }));

test('커밋이 그대로이거나 main만 합쳤으면 통과한다', () => {
  assert.equal(check(), '');
  commitOnMain('other.md');
  git('merge', '-q', '--no-edit', 'main');
  commitOnMain('post.md', { 18: 'main change' });
  git('merge', '-q', '--no-edit', 'main');
  assert.equal(check(), '');
});

test('새 커밋이 추가되면 실패한다', () => {
  write('post.md', { 2: 'pr change', 3: 'more' });
  commit('More');
  assert.match(check(), /main에서 오지 않은 커밋/);
});

test('합치는 커밋에 다른 수정을 섞으면 실패한다', () => {
  commitOnMain('other.md');
  git('merge', '-q', '--no-commit', '--no-ff', 'main');
  write('post.md', { 2: 'pr change ' });
  commit('Merge main');
  assert.match(check(), /다른 수정이 섞여/);
});

test('충돌을 고쳐 합쳤으면 실패한다', () => {
  commitOnMain('post.md', { 2: 'main change' });
  assert.throws(() => git('merge', '-q', '--no-edit', 'main'));
  write('post.md', { 2: 'pr change' });
  commit('Resolve');
  assert.match(check(), /충돌/);
});

test('main에 같은 변경이 들어와 PR 내용이 줄면 실패한다', () => {
  write('second.md');
  commit('Second');
  approved = git('rev-parse', 'HEAD');
  commitOnMain('second.md');
  git('merge', '-q', '--no-edit', 'main');
  assert.match(check(), /변경 내용이 지시받은 시점과 다릅니다/);
});

test('기록을 다시 쓰면 실패한다', () => {
  git('commit', '-q', '--amend', '-m', 'Rewritten');
  assert.match(check(), /기록이 바뀌었습니다/);
});
