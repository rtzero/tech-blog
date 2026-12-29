import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findZone, RULESET, setupDeploy } from './setup-deploy.mjs';

const site = { url: 'https://dev.example.net', github: 'https://github.com/owner/tech-blog' };

function fakeRunner({ canCreateTokens = true, secrets = [], rulesets = [] } = {}) {
  const calls = [];
  const runner = {
    useAccount: (id) => calls.push({ kind: 'account', id }),
    deploy: (args) => calls.push({ kind: 'deploy', args }),
    cf(args) {
      calls.push({ kind: 'cf', args });
      const command = args.slice(0, 3).join(' ');
      if (command.startsWith('zones list')) {
        return args[3] === 'example.net' ? [{ name: 'example.net', account: { id: 'acct' } }] : [];
      }
      if (command.startsWith('accounts tokens permission-groups')) {
        if (!canCreateTokens) throw new Error('403');
        return [{ id: 'perm', name: 'Individual Workers Editor' }];
      }
      if (command.startsWith('workers get')) return { id: 'tag' };
      if (command === 'accounts tokens create') return { id: 'token-id', value: 'secret-value' };
      throw new Error(`unexpected cf ${command}`);
    },
    gh(args, input) {
      calls.push({ kind: 'gh', args, input });
      if (args[1] === 'list') return JSON.stringify(secrets);
      if (args[0] === 'secret') return '';
      const [, , method, path] = args;
      if (method !== 'GET') return '{}';
      if (path === 'repos/owner/tech-blog') return JSON.stringify({ default_branch: 'main' });
      if (path.endsWith('deployment-branch-policies')) return JSON.stringify({ branch_policies: [] });
      if (path.endsWith('/rulesets')) return JSON.stringify(rulesets);
      throw new Error(`unexpected gh ${path}`);
    },
  };
  return { runner, calls };
}

test('사이트 주소가 속한 도메인을 고른다', () => {
  const zones = [{ name: 'other-example.net' }, { name: 'example.net' }];
  assert.equal(findZone(zones, 'dev.example.net').name, 'example.net');
});

test('처음 배포 뒤 Worker 하나만 고칠 수 있는 토큰을 시크릿에 저장한다', () => {
  const { runner, calls } = fakeRunner();
  const logs = [];
  setupDeploy({ site, runner, log: (line) => logs.push(line) });

  const deploy = calls.find((call) => call.kind === 'deploy');
  assert.deepEqual(deploy.args, ['deploy', './dist', '--mode', 'setup']);

  const create = calls.find((call) => call.kind === 'cf' && call.args[2] === 'create');
  const [policy] = JSON.parse(create.args[create.args.indexOf('--policies') + 1]);
  assert.deepEqual(policy.resources, {
    'com.cloudflare.api.account.acct': { 'com.cloudflare.edge.worker.script.tag': '*' },
  });

  const secret = calls.find((call) => call.args?.[2] === 'CLOUDFLARE_API_TOKEN');
  assert.equal(secret.input, 'secret-value');
  assert.ok(!secret.args.includes('secret-value'));
  assert.ok(logs.every((line) => !line.includes('secret-value')));
  const rulesets = calls
    .filter((call) => call.kind === 'gh' && call.args[2] === 'POST' && call.args[3].endsWith('/rulesets'))
    .map((call) => JSON.parse(call.input));
  assert.deepEqual(rulesets, [RULESET]);
});

test('main은 우회 없이 check를 통과한 PR로만 바뀌게 한다', () => {
  const rules = Object.fromEntries(RULESET.rules.map((rule) => [rule.type, rule.parameters]));
  assert.deepEqual(Object.keys(rules), ['deletion', 'non_fast_forward', 'pull_request', 'required_status_checks']);
  assert.deepEqual(RULESET.bypass_actors, []);
  assert.equal(rules.pull_request.required_approving_review_count, 0);
  assert.equal(rules.required_status_checks.strict_required_status_checks_policy, true);
  assert.equal(rules.required_status_checks.required_status_checks[0].context, 'check');
});

test('이미 있는 protect-main 규칙은 바꾸지 않는다', () => {
  const { runner, calls } = fakeRunner({ rulesets: [{ id: 1, name: 'protect-main' }] });
  setupDeploy({ site, runner, log() {} });
  const changed = calls.filter((call) => call.kind === 'gh' && call.args[2] !== 'GET' && call.args[3]?.includes('/rulesets'));
  assert.deepEqual(changed, []);
});

test('토큰을 만들 수 없으면 배포 전에 멈춘다', () => {
  const { runner, calls } = fakeRunner({ canCreateTokens: false });
  assert.throws(() => setupDeploy({ site, runner, log() {} }), /Account API Token Provisioning/);
  assert.ok(!calls.some((call) => call.kind === 'deploy'));
});

test('이미 배포 토큰이 있으면 멈춘다', () => {
  const { runner, calls } = fakeRunner({ secrets: [{ name: 'CLOUDFLARE_API_TOKEN' }] });
  assert.throws(() => setupDeploy({ site, runner, log() {} }), /CLOUDFLARE_API_TOKEN/);
  assert.ok(!calls.some((call) => call.kind === 'deploy'));
});
