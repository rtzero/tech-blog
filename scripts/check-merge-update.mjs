import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 병합 지시를 받은 커밋(approved)과 지금 PR 커밋(head)의 차이가 main을 그대로 합친 것뿐인지 확인합니다.
export function findChanges({ cwd, main, approved, head }) {
  function run(args, input) {
    const result = spawnSync('git', args, { cwd, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (result.error) throw result.error;
    return result;
  }
  function git(args, input) {
    const { status, stdout, stderr } = run(args, input);
    if (status !== 0) throw new Error(`git ${args[0]} 실행에 실패했습니다.\n${stderr.trim()}`);
    return stdout.trim();
  }
  const patchId = (commit) => {
    const diff = git(['diff', '--no-ext-diff', '--no-textconv', '--full-index', `${main}...${commit}`]);
    return git(['patch-id', '--verbatim'], `${diff}\n`).split(' ')[0];
  };

  const from = git(['rev-parse', '--verify', `${approved}^{commit}`]);
  const to = git(['rev-parse', '--verify', `${head}^{commit}`]);
  if (from === to) return [];
  if (run(['merge-base', '--is-ancestor', from, to]).status !== 0) {
    return ['지시받은 커밋이 지금 PR에 없습니다. 브랜치 기록이 바뀌었습니다.'];
  }
  const added = git(['rev-list', '--no-merges', `${from}..${to}`, `^${main}`]);
  if (added) return [`main에서 오지 않은 커밋이 있습니다: ${added.split('\n').join(', ')}`];

  const merged = run(['merge-tree', '--write-tree', from, git(['merge-base', main, to])]);
  if (merged.status === 1) return ['main을 합칠 때 충돌이 있었습니다.'];
  if (merged.status !== 0) throw new Error(`git merge-tree 실행에 실패했습니다.\n${merged.stderr.trim()}`);
  if (merged.stdout.trim() !== git(['rev-parse', `${to}^{tree}`])) return ['main을 합치는 커밋에 다른 수정이 섞여 있습니다.'];
  if (patchId(from) !== patchId(to)) return ['PR의 변경 내용이 지시받은 시점과 다릅니다.'];
  return [];
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [approved, head] = process.argv.slice(2);
  try {
    if (!approved || !head) throw new Error('사용법: npm run check:merge-update -- <지시받은 커밋> <지금 PR 커밋>');
    const changes = findChanges({ cwd: process.cwd(), main: 'origin/main', approved, head });
    if (changes.length > 0) throw new Error(`다시 물어야 합니다.\n${changes.join('\n')}`);
    console.log('지시받은 뒤 PR의 변경 내용이 바뀌지 않았습니다.');
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
