import { getCollection, type CollectionEntry } from 'astro:content';
import { categories } from './site';

export type Post = CollectionEntry<'blog'>;

export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('blog');
  return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export const hasPublished = (posts: Post[]) => posts.some((post) => !post.data.sample);

export function countBy(values: string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
}

export function buildCategoryTree(posts: Post[]) {
  return categories.map((category) => {
    const entries = posts.filter((post) => post.data.category === category.id);
    const subcategories = countBy(
      entries.flatMap((post) => (post.data.subcategory ? [post.data.subcategory] : [])),
    );
    return { ...category, count: entries.length, subcategories };
  });
}
