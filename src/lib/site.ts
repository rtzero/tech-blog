import siteConfig from '../../config/site.json';
import categoryConfig from '../../config/categories.json';

export const site = siteConfig as Omit<typeof siteConfig, 'github' | 'verification'> & {
  github?: string;
  verification?: Partial<typeof siteConfig.verification>;
};

export interface Category {
  id: string;
  name: string;
  description?: string;
}

export const categories: Category[] = categoryConfig;

export function getCategory(id: string): Category {
  const category = categories.find((item) => item.id === id);
  if (!category) throw new Error(`알 수 없는 카테고리입니다: ${id}`);
  return category;
}

export const categoryUrl = (id: string, subcategory?: string) =>
  subcategory ? `/category/${id}/${subcategory}/` : `/category/${id}/`;

export const postUrl = (id: string) => `/blog/${id}/`;

export const tagUrl = (tag: string) => `/tags/${encodeURIComponent(tag)}/`;

export const sourceMeta = (source: { publisher: string; version?: string; checkedAt: Date }) =>
  [source.publisher, source.version, `${formatDate(source.checkedAt)} 확인`].filter(Boolean).join(' · ');

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10).replaceAll('-', '.');
}
