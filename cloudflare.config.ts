import { defineConfig } from 'cf/config';
import { readFileSync } from 'node:fs';

const site = JSON.parse(readFileSync(new URL('./config/site.json', import.meta.url), 'utf8'));

export default defineConfig(({ mode }) => ({
  worker: {
    name: 'tech-blog',
    compatibilityDate: '2026-12-29',
    workersDev: false,
    previewUrls: false,
    assets: { notFoundHandling: '404-page' },
    // 도메인 연결은 처음 설정할 때만 한다. 이후 자동 배포 토큰에는 도메인 권한이 없다.
    ...(mode === 'setup' ? { domains: [new URL(site.url).hostname] } : {}),
  },
}));
