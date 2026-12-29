import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TOPIC_STATUSES = ['proposed', 'approved', 'done', 'skipped'];
const PRIORITIES = ['high', 'medium', 'low'];
const REQUIRED_FIELDS = ['title', 'description', 'pubDate', 'category', 'tags', 'topicKey', 'version', 'sources'];
const OPTIONAL_FIELDS = ['updatedDate', 'subcategory', 'sample'];
const REQUIRED_SOURCE_FIELDS = ['title', 'url', 'publisher', 'checkedAt'];
const SOURCE_FIELDS = [...REQUIRED_SOURCE_FIELDS, 'version'];
const EPIC_HOSTS = ['dev.epicgames.com', 'docs.unrealengine.com', 'www.unrealengine.com'];
const POST_FIELDS = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS];

const isEmpty = (value) =>
  value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function readYaml(path) {
  return parse(readFileSync(path, 'utf8'));
}

function findDuplicates(values) {
  const seen = new Set();
  const duplicates = new Set();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}

const withoutHash = (url) => url.replace(/#.*$/, '');

// 코드와 이미지 주소는 독자가 누르는 링크가 아니므로 뺍니다.
function bodyLinks(body) {
  const text = body
    .replace(/^ {0,3}(`{3,}|~{3,})[\s\S]*?^ {0,3}\1[`~]*[ \t]*$/gm, '')
    .replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  const urls = text.match(/https?:\/\/(?:[^\s()<>"]|\([^\s()<>]*\))+/g) ?? [];
  return new Set(urls.map((url) => withoutHash(url.replace(/[.,;:!?*]+$/, ''))));
}

function checkSources(data, body, fail) {
  const urls = [];
  for (const source of data.sources) {
    const name = source?.title || source?.url || '이름 없음';
    for (const field of REQUIRED_SOURCE_FIELDS) {
      if (isEmpty(source?.[field])) fail(`참고 자료 "${name}"에 ${field}이(가) 없습니다.`);
    }
    for (const field of Object.keys(source ?? {})) {
      if (!SOURCE_FIELDS.includes(field)) fail(`참고 자료 "${name}"에 알 수 없는 항목 ${field}이(가) 있습니다.`);
    }
    if (!isEmpty(source?.version) && typeof source.version !== 'string') {
      fail(`참고 자료 "${name}"의 version은 따옴표로 감쌉니다.`);
    }
    if (!isEmpty(source?.checkedAt) && Number.isNaN(new Date(source.checkedAt).valueOf())) {
      fail(`참고 자료 "${name}"의 checkedAt이 올바른 날짜가 아닙니다.`);
    }
    if (isEmpty(source?.url)) continue;
    if (!/^https?:\/\/\S+$/.test(source.url) || !URL.canParse(source.url)) {
      fail(`참고 자료 "${name}"의 url은 http(s) 주소여야 합니다.`);
      continue;
    }
    urls.push(source.url);
  }

  for (const url of findDuplicates(urls)) fail(`참고 자료 ${url}이(가) 중복됩니다.`);
  const linked = bodyLinks(body);
  const listed = new Set(urls.map(withoutHash));
  for (const url of listed) {
    if (!linked.has(url)) fail(`참고 자료 ${url}을(를) 본문의 해당 설명 옆에도 링크하세요.`);
  }
  for (const url of linked) {
    if (!listed.has(url)) fail(`본문 링크 ${url}이(가) sources에 없습니다.`);
  }
  if (/^\[Unreal/i.test(data.title ?? '') && !urls.some((url) => EPIC_HOSTS.includes(new URL(url).hostname))) {
    fail('Unreal 글의 sources에는 Epic 공식 문서가 하나 이상 있어야 합니다.');
  }
}

function readPosts(root, errors) {
  const dir = join(root, 'src/content/blog');
  const posts = [];
  for (const file of readdirSync(dir).sort()) {
    if (file.startsWith('.')) continue;
    if (!file.endsWith('.md')) {
      errors.push(`${file}: src/content/blog 에는 .md 파일만 둡니다.`);
      continue;
    }
    const text = readFileSync(join(dir, file), 'utf8');
    const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const data = match ? parse(match[1]) : undefined;
    if (!data || typeof data !== 'object') {
      errors.push(`${file}: frontmatter를 읽을 수 없습니다.`);
      continue;
    }
    posts.push({ file, data, body: text.slice(match[0].length) });
  }
  return posts;
}

function checkPosts(posts, categoryIds, errors) {
  for (const { file, data, body } of posts) {
    const fail = (message) => errors.push(`${file}: ${message}`);

    for (const field of REQUIRED_FIELDS) {
      if (isEmpty(data[field])) fail(`필수 항목 ${field}이(가) 없습니다.`);
    }
    for (const field of Object.keys(data)) {
      if (!POST_FIELDS.includes(field)) fail(`알 수 없는 항목 ${field}이(가) 있습니다.`);
    }
    if (!isEmpty(data.category) && !categoryIds.includes(data.category)) {
      fail(`config/categories.json에 없는 카테고리 ${data.category}입니다.`);
    }
    if (!isEmpty(data.subcategory) && !SLUG.test(data.subcategory)) {
      fail(`subcategory "${data.subcategory}"는 영문 소문자, 숫자, 하이픈만 사용합니다.`);
    }
    if (!isEmpty(data.topicKey)) {
      if (!SLUG.test(data.topicKey)) fail(`topicKey "${data.topicKey}"는 영문 소문자, 숫자, 하이픈만 사용합니다.`);
      if (file !== `${data.topicKey}.md`) fail(`파일 이름은 ${data.topicKey}.md 여야 합니다.`);
    }
    if (!isEmpty(data.pubDate) && Number.isNaN(new Date(data.pubDate).valueOf())) {
      fail('pubDate가 올바른 날짜가 아닙니다.');
    }
    if (Array.isArray(data.tags)) {
      for (const tag of data.tags) {
        if (typeof tag !== 'string' || !/^[0-9A-Za-z가-힣_+][0-9A-Za-z가-힣_+.-]*$/.test(tag)) {
          fail(`태그 "${tag}"에는 문자, 숫자, + . _ - 만 띄어쓰기 없이 씁니다.`);
        }
      }
      for (const tag of findDuplicates(data.tags)) fail(`태그 "${tag}"가 중복됩니다.`);
    } else if (!isEmpty(data.tags)) {
      fail('tags는 목록이어야 합니다.');
    }
    if (Array.isArray(data.sources)) {
      checkSources(data, body, fail);
    } else if (!isEmpty(data.sources)) {
      fail('sources는 목록이어야 합니다.');
    }
  }

  const keys = posts.map(({ data }) => data.topicKey).filter((key) => !isEmpty(key));
  for (const key of findDuplicates(keys)) {
    const files = posts.filter(({ data }) => data.topicKey === key).map(({ file }) => file);
    errors.push(`topicKey "${key}"가 중복됩니다: ${files.join(', ')}`);
  }
}

function checkTopics(topics, categoryIds, posts, errors) {
  if (!Array.isArray(topics)) {
    errors.push('topics.yaml에는 topics 목록이 있어야 합니다.');
    return;
  }
  const published = new Set(posts.map(({ data }) => data.topicKey));
  for (const topic of topics) {
    const fail = (message) => errors.push(`topics.yaml (${topic?.topicKey ?? '이름 없음'}): ${message}`);
    if (!SLUG.test(topic?.topicKey ?? '')) fail('topicKey가 올바르지 않습니다.');
    if (isEmpty(topic?.title)) fail('title이 없습니다.');
    if (!categoryIds.includes(topic?.category)) fail(`없는 카테고리 ${topic?.category}입니다.`);
    if (!PRIORITIES.includes(topic?.priority)) fail(`priority는 ${PRIORITIES.join(', ')} 중 하나여야 합니다.`);
    if (!TOPIC_STATUSES.includes(topic?.status)) fail(`status는 ${TOPIC_STATUSES.join(', ')} 중 하나여야 합니다.`);
    if (['proposed', 'approved'].includes(topic?.status) && published.has(topic.topicKey)) {
      fail('이미 같은 topicKey의 글이 있습니다. status를 done으로 바꾸세요.');
    }
  }
  for (const key of findDuplicates(topics.map((topic) => topic?.topicKey))) {
    errors.push(`topics.yaml: topicKey "${key}"가 중복됩니다.`);
  }
}

function fieldNames(fields) {
  return fields.map((field) => field.name).filter((name) => name !== 'body').sort();
}

function checkPagesConfig(root, topics, site, errors) {
  const config = readYaml(join(root, '.pages.yml'));
  if (config?.settings?.site?.url !== site.url) {
    errors.push(`.pages.yml: settings.site.url을 config/site.json과 같은 ${site.url}로 맞추세요.`);
  }
  if (config?.settings?.content?.merge !== true) {
    errors.push('.pages.yml: settings.content.merge는 true여야 합니다.');
  }
  const posts = config.content?.find((item) => item.path === 'src/content/blog');
  const expected = [...POST_FIELDS].sort().join(',');
  if (!posts || fieldNames(posts.fields).join(',') !== expected) {
    errors.push(`.pages.yml: 글 항목은 ${expected} 전부여야 합니다.`);
  }
  const sourceFields = posts?.fields.find((field) => field.name === 'sources')?.fields ?? [];
  const expectedSource = [...SOURCE_FIELDS].sort().join(',');
  if (fieldNames(sourceFields).join(',') !== expectedSource) {
    errors.push(`.pages.yml: 참고 자료 항목은 ${expectedSource} 전부여야 합니다.`);
  }
  const topicFile = config.content?.find((item) => item.path === 'topics.yaml');
  const topicNames = new Set(topicFile ? fieldNames(topicFile.fields[0]?.fields ?? []) : []);
  for (const key of new Set((Array.isArray(topics) ? topics : []).flatMap((topic) => Object.keys(topic ?? {})))) {
    if (!topicNames.has(key)) errors.push(`.pages.yml: topics.yaml의 ${key} 항목이 정의되어 있지 않습니다.`);
  }
  for (const path of ['config/site.json', 'config/categories.json']) {
    const entry = config.content?.find((item) => item.path === path);
    const data = readJson(join(root, path));
    const rows = Array.isArray(data) ? data : [data];
    const names = new Set(entry ? fieldNames(entry.fields) : []);
    for (const key of new Set(rows.flatMap((row) => Object.keys(row)))) {
      if (!names.has(key)) errors.push(`.pages.yml: ${path}의 ${key} 항목이 정의되어 있지 않습니다.`);
    }
  }
}

export function checkContent(root) {
  const errors = [];

  const site = readJson(join(root, 'config/site.json'));
  if (isEmpty(site.name)) errors.push('config/site.json: name이 없습니다.');
  if (!/^https?:\/\/[^/]+$/.test(site.url ?? '')) {
    errors.push('config/site.json: url은 https://devnote.rtzero.net 처럼 끝에 / 없이 적습니다.');
  }

  const categories = readJson(join(root, 'config/categories.json'));
  const categoryIds = categories.map((category) => category.id);
  if (categoryIds.length === 0) errors.push('config/categories.json: 카테고리가 하나 이상 있어야 합니다.');
  for (const category of categories) {
    if (!SLUG.test(category.id ?? '')) errors.push(`config/categories.json: id "${category.id}"가 올바르지 않습니다.`);
    if (isEmpty(category.name)) errors.push(`config/categories.json: ${category.id}의 name이 없습니다.`);
  }
  for (const id of findDuplicates(categoryIds)) errors.push(`config/categories.json: id "${id}"가 중복됩니다.`);

  const posts = readPosts(root, errors);
  checkPosts(posts, categoryIds, errors);

  const { topics } = readYaml(join(root, 'topics.yaml')) ?? {};
  checkTopics(topics, categoryIds, posts, errors);
  checkPagesConfig(root, topics, site, errors);

  return { errors, postCount: posts.length };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url));
  const { errors, postCount } = checkContent(root);
  if (errors.length > 0) {
    console.error(`콘텐츠 검사에서 문제 ${errors.length}개를 찾았습니다.`);
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
  }
  console.log(`콘텐츠 검사를 통과했습니다. (글 ${postCount}개)`);
}
