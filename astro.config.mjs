// @ts-check
import { readdirSync, readFileSync } from 'node:fs';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { parse } from 'yaml';

const site = JSON.parse(readFileSync(new URL('./config/site.json', import.meta.url), 'utf8'));
const postsDir = new URL('./src/content/blog/', import.meta.url);

// 사이트맵에는 정식으로 게시한 글과 그 글이 들어 있는 목록만 넣습니다.
const indexedPaths = new Set(['/']);
for (const file of readdirSync(postsDir).filter((name) => name.endsWith('.md'))) {
  const text = readFileSync(new URL(file, postsDir), 'utf8');
  const post = parse(text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '');
  if (!post || post.sample === true) continue;
  indexedPaths.add(`/blog/${file.slice(0, -3)}/`);
  indexedPaths.add(`/category/${post.category}/`);
  if (post.subcategory) indexedPaths.add(`/category/${post.category}/${post.subcategory}/`);
  indexedPaths.add('/tags/');
  for (const tag of post.tags ?? []) indexedPaths.add(`/tags/${tag}/`);
}

export default defineConfig({
  site: site.url,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [sitemap({ filter: (page) => indexedPaths.has(decodeURIComponent(new URL(page).pathname)) })],
  markdown: {
    shikiConfig: { theme: 'github-dark-default' },
  },
});
