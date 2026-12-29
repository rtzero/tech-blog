import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import sanitizeHtml from 'sanitize-html';
import { getPosts, type Post } from '../lib/posts';
import { getCategory, postUrl, site, sourceMeta } from '../lib/site';

const absolute = (path: string) => new URL(path, site.url).href;

const escapeText = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

function fullContent(post: Post): string {
  const sources = post.data.sources.map((source) => {
    const href = source.url.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    return `<li><a href="${href}">${escapeText(source.title)}</a> (${escapeText(sourceMeta(source))})</li>`;
  });
  const html = `${post.rendered?.html ?? ''}<h2>참고 자료</h2><ul>${sources.join('')}</ul>`;
  return sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img'],
    allowedAttributes: { ...sanitizeHtml.defaults.allowedAttributes, code: ['class'] },
    transformTags: {
      a: (tagName, attribs) => ({ tagName, attribs: attribs.href?.startsWith('/') ? { ...attribs, href: absolute(attribs.href) } : attribs }),
      img: (tagName, attribs) => ({ tagName, attribs: attribs.src?.startsWith('/') ? { ...attribs, src: absolute(attribs.src) } : attribs }),
    },
  });
}

export const GET: APIRoute = async () => {
  const posts = (await getPosts()).filter((post) => !post.data.sample);
  return rss({
    title: site.name,
    description: site.description,
    site: site.url,
    trailingSlash: true,
    customData: '<language>ko</language>',
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.pubDate,
      link: postUrl(post.id),
      categories: [getCategory(post.data.category).name, ...post.data.tags],
      content: fullContent(post),
    })),
  });
};
