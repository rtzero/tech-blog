import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseDocument } from 'yaml';

const BRANCH = 'topics';
const FILE = 'topics.yaml';
const POSTS = 'src/content/blog/';
const MAIN_CATEGORIES = ['game', 'ai'];
const PRIORITIES = ['next', 'high', 'medium', 'low'];
const STATUSES = ['proposed', 'approved', 'drafted', 'skipped'];
const EDITABLE = ['title', 'category', 'priority', 'status', 'note'];
const FIELDS = ['topicKey', ...EDITABLE];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_ATTEMPTS = 5;
const REFILL_AT = 4;
const REFILL_COUNT = 3;

const USAGE = `사용법: npm run topics -- <명령>
  list                     목록 보기
  pick                     다음에 쓸 주제 보기
  claim [주제 키]          다음 주제나 지정한 주제를 drafted로 바꾸고 초안 시작
  refill                   새 후보를 제안할 때인지 보기
  add <파일|-> [--approved]  YAML 목록의 글감 추가. 기본 상태는 proposed
  set <주제 키> 항목=값...  title, category, priority, status, note 변경
  next <주제 키>           승인된 주제를 다음 글로 지정`;

export function validateTopics(topics, categoryIds) {
  if (!Array.isArray(topics)) return [`${FILE}에는 topics 목록이 있어야 합니다.`];
  const errors = [];
  const seen = new Set();
  for (const topic of topics) {
    const key = topic?.topicKey;
    const fail = (message) => errors.push(`${key ?? '이름 없음'}: ${message}`);
    if (typeof key !== 'string' || !SLUG.test(key)) fail('topicKey는 영문 소문자, 숫자, 하이픈만 사용합니다.');
    if (seen.has(key)) fail('topicKey가 중복됩니다.');
    seen.add(key);
    if (typeof topic?.title !== 'string' || topic.title.trim() === '') fail('title이 없습니다.');
    if (!categoryIds.includes(topic?.category)) fail(`없는 카테고리 ${topic?.category}입니다.`);
    if (!PRIORITIES.includes(topic?.priority)) fail(`priority는 ${PRIORITIES.join(', ')} 중 하나여야 합니다.`);
    if (!STATUSES.includes(topic?.status)) fail(`status는 ${STATUSES.join(', ')} 중 하나여야 합니다.`);
    if (topic?.note !== undefined && typeof topic.note !== 'string') fail('note는 글자여야 합니다.');
    for (const field of Object.keys(topic ?? {})) {
      if (!FIELDS.includes(field)) fail(`알 수 없는 항목 ${field}이(가) 있습니다.`);
    }
  }
  return errors;
}

export function pickTopic(topics, posts) {
  const published = new Set(posts.map((post) => post.topicKey));
  const ready = topics.filter((topic) => topic.status === 'approved' && !published.has(topic.topicKey));
  const pinned = ready.find((topic) => topic.priority === 'next');
  if (pinned) return pinned;

  const recent = posts
    .filter((post) => post.sample !== true)
    .sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate))
    .slice(0, 9);
  const mainCount = recent.filter((post) => MAIN_CATEGORIES.includes(post.category)).length;
  const othersAllowed = mainCount * 2 >= recent.length + 1;
  const rank = (topic) => PRIORITIES.indexOf(topic.priority) * 2 + (topic.category === recent[0]?.category ? 1 : 0);
  return ready
    .filter((topic) => othersAllowed || MAIN_CATEGORIES.includes(topic.category))
    .sort((a, b) => rank(a) - rank(b))[0];
}

export function planRefill(topics, posts) {
  const published = new Set(posts.map((post) => post.topicKey));
  const unpublished = topics.filter((topic) => !published.has(topic.topicKey));
  const approved = unpublished.filter((topic) => topic.status === 'approved');
  const proposed = unpublished.filter((topic) => topic.status === 'proposed');
  const count = approved.length <= REFILL_AT && proposed.length === 0 ? REFILL_COUNT : 0;
  const mainCount = approved.filter((topic) => MAIN_CATEGORIES.includes(topic.category)).length;
  // 새 후보와, 새 후보를 더한 전체 목록이 모두 Game과 AI 절반 이상이 되게 합니다.
  const mainNeeded = Math.max(Math.ceil(count / 2), Math.ceil((approved.length + count) / 2) - mainCount);
  return { approved, proposed, count, mainNeeded: Math.min(count, mainNeeded) };
}

function findIndex(topics, key) {
  const index = topics.findIndex((topic) => topic.topicKey === key);
  if (index < 0) throw new Error(`${key} 주제가 목록에 없습니다.`);
  return index;
}

function requireReady(topic, posts) {
  if (posts.some((post) => post.topicKey === topic.topicKey)) throw new Error(`${topic.topicKey} 글이 이미 있습니다.`);
  if (topic.status !== 'approved') throw new Error(`${topic.topicKey}의 상태가 approved가 아니라 ${topic.status}입니다.`);
}

export const changes = {
  claim: (key) => (doc, { topics, posts }) => {
    const topic = key ? topics[findIndex(topics, key)] : pickTopic(topics, posts);
    if (!topic) throw new Error('지금 쓸 수 있는 승인된 주제가 없습니다.');
    requireReady(topic, posts);
    doc.setIn(['topics', findIndex(topics, topic.topicKey), 'status'], 'drafted');
    return { message: `Start draft: ${topic.topicKey}`, topic };
  },
  add: (items, approved) => (doc, { topics, posts }) => {
    if (!Array.isArray(items) || items.length === 0) throw new Error('추가할 글감을 YAML 목록으로 적습니다.');
    const known = new Set([...topics, ...posts].map((item) => item.topicKey));
    for (const item of items) {
      if (known.has(item?.topicKey)) throw new Error(`${item.topicKey}이(가) 목록이나 글에 이미 있습니다.`);
      if (item?.status !== undefined) throw new Error('추가할 글감에는 status를 적지 않습니다.');
      const topic = { priority: 'medium', ...item, status: approved ? 'approved' : 'proposed' };
      const order = (field) => (FIELDS.includes(field) ? FIELDS.indexOf(field) : FIELDS.length);
      const entries = Object.entries(topic).filter(([, value]) => value !== null && value !== '');
      doc.addIn(['topics'], doc.createNode(Object.fromEntries(entries.sort(([a], [b]) => order(a) - order(b)))));
    }
    doc.get('topics').flow = false;
    return { message: `Add topics: ${items.map((item) => item.topicKey).join(', ')}` };
  },
  set: (key, values) => (doc, { topics, posts }) => {
    const index = findIndex(topics, key);
    if (values.status === 'approved' && posts.some((post) => post.topicKey === key)) {
      throw new Error(`${key} 글이 이미 있습니다. 기존 글을 고치세요.`);
    }
    for (const [field, value] of Object.entries(values)) {
      if (!EDITABLE.includes(field)) throw new Error(`${field}은(는) 바꿀 수 없습니다.`);
      if (field === 'note' && value === '') doc.deleteIn(['topics', index, field]);
      else doc.setIn(['topics', index, field], value);
    }
    return { message: `Update topic: ${key}` };
  },
  next: (key) => (doc, { topics, posts }) => {
    const index = findIndex(topics, key);
    requireReady(topics[index], posts);
    const { items } = doc.get('topics');
    const [node] = items.splice(index, 1);
    node.set('priority', 'next');
    items.unshift(node);
    return { message: `Write next: ${key}` };
  },
};

export function createStore(root, remote = 'origin') {
  const git = (args, cwd = root) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024 });
  const ref = (branch) => `refs/remotes/${remote}/${branch}`;

  function read() {
    git(['fetch', '--quiet', remote, ...['main', BRANCH].map((name) => `+refs/heads/${name}:${ref(name)}`)]);
    const base = git(['rev-parse', ref(BRANCH)]).trim();
    const files = git(['ls-tree', '-z', '--name-only', ref('main'), POSTS]).split('\0').filter((file) => file.endsWith('.md'));
    const posts = files.map((file) => {
      const text = git(['show', `${ref('main')}:${file}`]);
      const data = parse(text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '') ?? {};
      return { ...data, topicKey: file.slice(POSTS.length, -3) };
    });
    const categories = JSON.parse(git(['show', `${ref('main')}:config/categories.json`])).map((category) => category.id);
    const doc = parseDocument(git(['show', `${base}:${FILE}`]));
    if (doc.errors.length > 0) throw new Error(`${FILE}의 YAML 형식이 잘못됐습니다.\n${doc.errors[0].message}`);
    const topics = doc.toJS()?.topics;
    return { base, doc, topics, posts, categories, errors: validateTopics(topics, categories) };
  }

  function push(base, content, message) {
    const dir = mkdtempSync(join(tmpdir(), 'topics-'));
    try {
      git(['worktree', 'add', '--quiet', '--detach', dir, base]);
      writeFileSync(join(dir, FILE), content);
      git(['commit', '--quiet', '-m', message, '--', FILE], dir);
      git(['push', '--quiet', remote, `HEAD:refs/heads/${BRANCH}`], dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      git(['worktree', 'prune']);
    }
  }

  // 다른 에이전트가 먼저 push하면 최신 목록에 같은 변경을 다시 적용합니다.
  function update(change) {
    for (let attempt = 1; ; attempt += 1) {
      const state = read();
      if (!Array.isArray(state.topics)) throw new Error(state.errors.join('\n'));
      const { message, topic } = change(state.doc, state);
      const errors = validateTopics(state.doc.toJS().topics, state.categories);
      if (errors.length > 0) throw new Error(errors.join('\n'));
      const content = state.doc.toString({ lineWidth: 0 });
      if (content === git(['show', `${state.base}:${FILE}`])) return { message: '바뀐 내용이 없습니다.', topic };
      try {
        push(state.base, content, message);
        return { message, topic };
      } catch (error) {
        const moved = git(['ls-remote', remote, `refs/heads/${BRANCH}`]).split('\t')[0] !== state.base;
        if (!moved || attempt >= MAX_ATTEMPTS) throw error;
      }
    }
  }

  return { read, update };
}

function parseValues(args) {
  if (args.length === 0) throw new Error(USAGE);
  return Object.fromEntries(
    args.map((arg) => {
      const index = arg.indexOf('=');
      if (index < 1) throw new Error(`항목=값 형식이 아닙니다: ${arg}`);
      return [arg.slice(0, index), arg.slice(index + 1)];
    }),
  );
}

const describe = (topic) =>
  [`${topic.topicKey} [${topic.category}, ${topic.priority}]`, topic.title, topic.note].filter(Boolean).join('\n');

function describeRefill({ approved, proposed, count, mainNeeded }) {
  const action =
    count > 0
      ? `새 후보 ${count}개를 추가하세요. 그중 ${mainNeeded}개 이상은 Game이나 AI로 고릅니다.`
      : '새 후보를 추가하지 않습니다.';
  return [`승인된 주제 ${approved.length}개, 승인을 기다리는 후보 ${proposed.length}개`, action, ...proposed.map(describe)].join('\n');
}

export function runCommand(args, store) {
  const [command, ...rest] = args;
  if (['list', 'pick', 'refill'].includes(command)) {
    const { topics, posts, errors } = store.read();
    if (errors.length > 0) throw new Error(errors.join('\n'));
    if (command === 'pick') {
      const topic = pickTopic(topics, posts);
      return topic ? describe(topic) : '지금 쓸 수 있는 승인된 주제가 없습니다.';
    }
    if (command === 'refill') return describeRefill(planRefill(topics, posts));
    const published = new Set(posts.map((post) => post.topicKey));
    return topics
      .map((topic) => {
        const status = published.has(topic.topicKey) ? 'published' : topic.status;
        return [status, topic.priority, topic.category, topic.topicKey, topic.title].join('\t');
      })
      .join('\n');
  }

  let change;
  if (command === 'claim') change = changes.claim(rest[0]);
  else if (command === 'next' && rest[0]) change = changes.next(rest[0]);
  else if (command === 'set' && rest[0]) change = changes.set(rest[0], parseValues(rest.slice(1)));
  else if (command === 'add' && rest[0]) {
    const items = parse(readFileSync(rest[0] === '-' ? 0 : rest[0], 'utf8'));
    change = changes.add(items, rest.includes('--approved'));
  } else throw new Error(USAGE);

  const { message, topic } = store.update(change);
  return [message, topic && describe(topic)].filter(Boolean).join('\n');
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(runCommand(process.argv.slice(2), createStore(fileURLToPath(new URL('..', import.meta.url)))));
  } catch (error) {
    console.error(error.stderr?.trim() || error.message);
    process.exit(1);
  }
}
