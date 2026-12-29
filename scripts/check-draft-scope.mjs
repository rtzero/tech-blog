import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const allowed = [
  /^topics\.yaml$/,
  /^src\/content\/blog\/[^/]+\.md$/,
  /^public\/uploads\/.+\.(?:png|jpe?g|gif|webp|avif)$/i,
];

export function disallowedFiles(files) {
  return files.filter((file) => !allowed.some((pattern) => pattern.test(file)));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [base, head] = process.argv.slice(2);
  const output = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', `${base}...${head}`], {
    encoding: 'utf8',
  });
  const blocked = disallowedFiles(output.split('\0').filter(Boolean));
  if (blocked.length > 0) {
    console.error('초안 PR은 topics.yaml, src/content/blog/*.md, public/uploads의 이미지만 바꿀 수 있습니다.');
    for (const file of blocked) console.error(`- ${file}`);
    process.exit(1);
  }
  console.log('초안 PR의 변경 범위를 확인했습니다.');
}
