import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { categories } from './lib/site';

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, '영문 소문자, 숫자, 하이픈만 사용합니다.');

// Pages CMS가 비워 둔 선택 항목을 null이나 빈 문자열로 저장해도 받아들이도록 합니다.
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === null || value === '' ? undefined : value), schema.optional());

const categoryIds = categories.map((category) => category.id) as [string, ...string[]];

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '*.md' }),
  schema: z.strictObject({
    title: z.string().min(1),
    description: z.string().min(1),
    pubDate: z.coerce.date(),
    updatedDate: optional(z.coerce.date()),
    category: z.enum(categoryIds),
    subcategory: optional(slug),
    tags: z.array(z.string().min(1)).min(1),
    topicKey: slug,
    version: z.string().min(1),
    sources: z
      .array(
        z.strictObject({
          title: z.string().min(1),
          url: z.url({ protocol: /^https?$/ }),
          publisher: z.string().min(1),
          version: optional(z.string().min(1)),
          checkedAt: z.coerce.date(),
        }),
      )
      .min(1),
    sample: z.preprocess((value) => value ?? false, z.boolean()),
  }),
});

export const collections = { blog };
