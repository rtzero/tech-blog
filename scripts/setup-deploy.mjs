import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER = 'tech-blog';
const ENVIRONMENT = 'production';
const BRANCH = 'main';
const PERMISSION = 'Individual Workers Editor';
const REPOSITORY_ADMIN_ROLE = 5;
const GITHUB_ACTIONS_APP = 15368;
const MAIN_ONLY = { ref_name: { include: [`refs/heads/${BRANCH}`], exclude: [] } };

// 우회 목록은 규칙 집합 전체에 적용됩니다. check를 관리자도 건너뛰지 못하게 하려고 둘로 나눕니다.
export const RULESETS = [
  {
    name: 'protect-main',
    target: 'branch',
    enforcement: 'active',
    conditions: MAIN_ONLY,
    bypass_actors: [{ actor_id: REPOSITORY_ADMIN_ROLE, actor_type: 'RepositoryRole', bypass_mode: 'pull_request' }],
    rules: [{ type: 'update', parameters: { update_allows_fetch_and_merge: false } }],
  },
  {
    name: 'require-check-main',
    target: 'branch',
    enforcement: 'active',
    conditions: MAIN_ONLY,
    bypass_actors: [],
    rules: [
      { type: 'deletion' },
      { type: 'non_fast_forward' },
      {
        type: 'pull_request',
        parameters: {
          required_approving_review_count: 0,
          dismiss_stale_reviews_on_push: false,
          require_code_owner_review: false,
          require_last_push_approval: false,
          required_review_thread_resolution: false,
        },
      },
      {
        type: 'required_status_checks',
        parameters: {
          strict_required_status_checks_policy: false,
          required_status_checks: [{ context: 'check', integration_id: GITHUB_ACTIONS_APP }],
        },
      },
    ],
  },
];

export function createRunner(root) {
  const env = { ...process.env, CF_SEND_TELEMETRY: 'false' };
  delete env.CLOUDFLARE_API_TOKEN;

  function run(command, args, { input, show = false } = {}) {
    const result = spawnSync(command, args, {
      cwd: root,
      env,
      input,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      stdio: show ? 'inherit' : 'pipe',
    });
    if (result.error || result.status !== 0) {
      const detail = result.error?.message ?? `${result.stderr ?? ''}${result.stdout ?? ''}`.trim();
      throw new Error(`${args.slice(0, 4).join(' ')} 실행에 실패했습니다.\n${detail}`);
    }
    return result.stdout ?? '';
  }

  const cfPath = join(root, 'node_modules', 'cf', 'bin', 'cf');
  return {
    cf: (args) => {
      const output = run(process.execPath, [cfPath, ...args, '--quiet']);
      try {
        return JSON.parse(output);
      } catch {
        throw new Error(`cf ${args.slice(0, 3).join(' ')}의 결과를 읽지 못했습니다.`);
      }
    },
    deploy: (args) => run(process.execPath, [cfPath, ...args], { show: true }),
    gh: (args, input) => run('gh', args, { input }),
    useAccount: (accountId) => {
      env.CLOUDFLARE_ACCOUNT_ID = accountId;
    },
  };
}

export function findZone(zones, hostname) {
  return zones
    .filter((zone) => hostname === zone.name || hostname.endsWith(`.${zone.name}`))
    .sort((a, b) => b.name.length - a.name.length)[0];
}

export function setupDeploy({ site, runner, log = console.log }) {
  const repo = new URL(site.github).pathname.slice(1);
  const hostname = new URL(site.url).hostname;
  const api = (method, path, body) =>
    runner.gh(
      ['api', '--method', method, `repos/${repo}${path}`, ...(body ? ['--input', '-'] : [])],
      body ? JSON.stringify(body) : undefined,
    );
  const setSecret = (name, value) =>
    runner.gh(['secret', 'set', name, '--env', ENVIRONMENT, '--repo', repo], value);

  const repository = JSON.parse(api('GET', ''));
  if (repository.default_branch !== BRANCH) {
    throw new Error(`${repo}의 기본 브랜치가 ${BRANCH}여야 합니다. 현재: ${repository.default_branch}`);
  }

  const labels = hostname.split('.');
  const candidates = labels.slice(0, -1).map((_, index) => labels.slice(index).join('.'));
  const zone = findZone(
    candidates.flatMap((name) => runner.cf(['zones', 'list', '--name', name])),
    hostname,
  );
  if (!zone) throw new Error(`Cloudflare에서 ${hostname}이 속한 도메인을 찾지 못했습니다.`);
  const accountId = zone.account.id;
  runner.useAccount(accountId);

  let groups;
  try {
    groups = runner.cf(['accounts', 'tokens', 'permission-groups', 'list']);
  } catch (error) {
    throw new Error(
      '토큰 발급 권한이 없습니다. cf auth login --force로 다시 로그인하고 Account API Token Provisioning을 켜세요.\n' +
        error.message,
    );
  }
  const permission = groups.find((group) => group.name === PERMISSION);
  if (!permission) throw new Error(`${PERMISSION} 권한을 찾지 못했습니다.`);

  api('PUT', `/environments/${ENVIRONMENT}`, {
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
  });
  const policiesPath = `/environments/${ENVIRONMENT}/deployment-branch-policies`;
  const existing = JSON.parse(api('GET', policiesPath)).branch_policies;
  for (const policy of existing) {
    if (policy.name !== BRANCH || policy.type === 'tag') api('DELETE', `${policiesPath}/${policy.id}`);
  }
  if (!existing.some((policy) => policy.name === BRANCH && policy.type !== 'tag')) {
    api('POST', policiesPath, { name: BRANCH, type: 'branch' });
  }

  const secrets = JSON.parse(
    runner.gh(['secret', 'list', '--env', ENVIRONMENT, '--repo', repo, '--json', 'name']),
  );
  if (secrets.some((secret) => secret.name === 'CLOUDFLARE_API_TOKEN')) {
    throw new Error('CLOUDFLARE_API_TOKEN이 이미 있습니다. 새로 발급하려면 이 시크릿과 이전 토큰을 먼저 지우세요.');
  }

  log(`1/3 ${WORKER} Worker를 처음 배포하고 ${hostname}을 연결합니다.`);
  runner.deploy(['deploy', './dist', '--mode', 'setup']);

  log('2/3 배포 전용 토큰을 만들어 GitHub 시크릿에 저장합니다.');
  const worker = runner.cf(['workers', 'get', WORKER]);
  if (!worker?.id) throw new Error(`${WORKER} Worker의 ID를 찾지 못했습니다.`);
  const policies = [
    {
      effect: 'allow',
      permission_groups: [{ id: permission.id }],
      resources: {
        [`com.cloudflare.api.account.${accountId}`]: {
          [`com.cloudflare.edge.worker.script.${worker.id}`]: '*',
        },
      },
    },
  ];
  const token = runner.cf([
    'accounts',
    'tokens',
    'create',
    '--name',
    `${WORKER}-github-deploy`,
    '--policies',
    JSON.stringify(policies),
  ]);
  if (!token?.value) throw new Error('발급한 토큰 값을 받지 못했습니다.');
  try {
    setSecret('CLOUDFLARE_ACCOUNT_ID', accountId);
    setSecret('CLOUDFLARE_API_TOKEN', token.value);
  } catch (error) {
    throw new Error(`시크릿을 저장하지 못했습니다. Cloudflare에서 토큰 ${token.id}을 지우세요.\n${error.message}`);
  }

  log('3/3 main은 check를 통과한 PR을 관리자가 병합할 때만 바뀌게 합니다.');
  const rulesets = JSON.parse(api('GET', '/rulesets'));
  for (const ruleset of RULESETS) {
    if (!rulesets.some(({ name }) => name === ruleset.name)) api('POST', '/rulesets', ruleset);
  }
  runner.gh(['variable', 'set', 'DEPLOY_ENABLED', '--body', 'true', '--repo', repo]);
  log('배포 설정을 마쳤습니다.');
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const site = JSON.parse(readFileSync(join(root, 'config/site.json'), 'utf8'));
  try {
    setupDeploy({ site, runner: createRunner(root) });
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
