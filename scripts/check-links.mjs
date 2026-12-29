import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}

function exists(pathname) {
  const target = join(dist, decodeURIComponent(pathname));
  return pathname.endsWith('/') ? existsSync(join(target, 'index.html')) : existsSync(target);
}

const missing = new Set();
const files = htmlFiles(dist);
for (const file of files) {
  const html = readFileSync(file, 'utf8');
  for (const [, href] of html.matchAll(/(?:href|src)="(\/(?!\/)[^"]*)"/g)) {
    const pathname = href.split(/[?#]/)[0];
    if (!exists(pathname)) missing.add(`${relative(dist, file)} -> ${pathname}`);
  }
}

if (missing.size > 0) {
  console.error('깨진 내부 링크가 있습니다.');
  for (const link of missing) console.error(`- ${link}`);
  process.exit(1);
}
console.log(`내부 링크 검사를 통과했습니다. (페이지 ${files.length}개)`);
