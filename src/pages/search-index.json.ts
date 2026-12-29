import type { APIRoute } from 'astro';
import { getPosts } from '../lib/posts';
import { formatDate, getCategory, postUrl } from '../lib/site';

export const GET: APIRoute = async () => {
  const posts = (await getPosts()).map((post) => ({
    title: post.data.title,
    description: post.data.description,
    url: postUrl(post.id),
    category: getCategory(post.data.category).name,
    date: formatDate(post.data.pubDate),
    sample: post.data.sample,
    text: [post.data.title, post.data.description, post.data.subcategory, post.data.version, ...post.data.tags, post.body]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
  }));
  return new Response(JSON.stringify(posts), { headers: { 'Content-Type': 'application/json' } });
};
