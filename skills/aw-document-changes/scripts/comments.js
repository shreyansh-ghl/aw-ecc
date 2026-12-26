'use strict';

const path = require('path');

const JS_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue']);
const TRIPLE_QUOTE_EXTENSIONS = new Set(['.py', '.java', '.kt', '.kts', '.dart', '.swift']);
const SUPPORTED_EXTENSIONS = new Set([...JS_EXTENSIONS, ...TRIPLE_QUOTE_EXTENSIONS, '.go']);

const DEFAULT_LIMIT = 1;
const MAX_KEPT_LENGTH = 100;
const MAX_DOC_LINES = 15;

const DIRECTIVE = new RegExp([
  'eslint', 'tslint', 'prettier', 'biome-', 'istanbul', '[cv]8 ignore', 'cspell', 'webpack', '@vite',
  '@ts-', '@jsx', '@flow', '@swagger', '@openapi', '@vitest', '@jest', '__PURE__', 'sourceMappingURL',
  '^///\\s*<', '#(?:end)?region', 'pragma', 'fall-?\\s?through', 'noinspection', 'nolint', 'NOSONAR',
  '^//go:', '^// \\+build', '^//export ', '^#!', '^#.*coding[:=]', '# type:', 'noqa', 'pylint', '# fmt:',
  'mypy:', 'ruff:', 'isort:', '// ignore', 'SPDX', 'copyright', 'licensed under', '@license', '@preserve',
].join('|'), 'i');

const DECLARATION = /^(?:export|declare|public|protected|open|abstract|final|static|async|function|class|interface|type|enum|struct|func|fun|suspend|data|sealed|module\.exports|exports\.|@\w|(?:[gs]et\s+)?[\w$<>?,\s]+\([^;]*[{:]?\s*$)/;
const GO_EXPORTED = /^(?:package\s|(?:func\s+(?:\([^)]*\)\s*)?|type\s+|var\s+|const\s+)[A-Z(])/;
const REGEX_PRECEDER = /(?:^|[(,=:[!&|?{};+\-*%~^<>]|\b(?:return|typeof|case|in|of|delete|void|throw|new|else|do|await|yield))$/;

/** Returns true when the comment engine can safely parse this file type. */
function isSupported(filePath) {
  return SUPPORTED_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

/** Resolves the allowed comment count from the environment, falling back to 1. */
function resolveLimit(env = process.env) {
  const raw = String(env.AW_DOCUMENT_CHANGES_LIMIT || '').trim();
  return /^\d+$/.test(raw) ? Number(raw) : DEFAULT_LIMIT;
}

function lineStartOf(source, index) {
  return source.lastIndexOf('\n', index - 1) + 1;
}

function lineEndOf(source, index) {
  const end = source.indexOf('\n', index);
  return end === -1 ? source.length : end;
}

function ownsItsLines(source, start, end) {
  return source.slice(lineStartOf(source, start), start).trim() === ''
    && source.slice(end, lineEndOf(source, end)).trim() === '';
}

function regexEnd(source, start) {
  let inClass = false;
  for (let i = start + 1; i < source.length && source[i] !== '\n'; i += 1) {
    if (source[i] === '\\') i += 1;
    else if (source[i] === '[') inClass = true;
    else if (source[i] === ']') inClass = false;
    else if (source[i] === '/' && !inClass) return i + 1;
  }
  return -1;
}

function quotedEnd(source, start, quote) {
  for (let i = start + 1; i < source.length; i += 1) {
    if (source[i] === '\\') i += 1;
    else if (source[i] === quote) return i + 1;
    else if (source[i] === '\n') return i;
  }
  return source.length;
}

/**
 * Finds comments that occupy whole lines. Trailing comments are left out because
 * separating them from code needs a real parser per language.
 * Returns null when the source ends mid-literal, meaning the scan is unreliable.
 */
function scan(source, ext) {
  const isJs = JS_EXTENSIONS.has(ext);
  const isPython = ext === '.py';
  const comments = [];
  const templateDepths = [];
  let inTemplate = false;
  let i = 0;

  const record = (start, end, kind) => {
    if (ownsItsLines(source, start, end)) comments.push({ start, end, kind, text: source.slice(start, end) });
  };

  while (i < source.length) {
    const ch = source[i];
    const pair = source.slice(i, i + 2);

    if (inTemplate) {
      if (ch === '\\' && isJs) i += 2;
      else if (ch === '`') { inTemplate = false; i += 1; }
      else if (isJs && pair === '${') { templateDepths.push(0); inTemplate = false; i += 2; }
      else i += 1;
      continue;
    }

    const triple = source.slice(i, i + 3);
    if (TRIPLE_QUOTE_EXTENSIONS.has(ext) && (triple === '"""' || triple === "'''")) {
      const end = source.indexOf(triple, i + 3);
      if (end === -1) return null;
      i = end + 3;
    } else if (ch === '"' || ch === "'") {
      i = quotedEnd(source, i, ch);
    } else if (ch === '`') {
      inTemplate = true;
      i += 1;
    } else if (isPython ? ch === '#' : pair === '//') {
      const end = lineEndOf(source, i);
      record(i, end, 'line');
      i = end;
    } else if (!isPython && pair === '/*') {
      const close = source.indexOf('*/', i + 2);
      if (close === -1) return null;
      record(i, close + 2, 'block');
      i = close + 2;
    } else if (isJs && ch === '/' && REGEX_PRECEDER.test(source.slice(Math.max(0, i - 40), i).trimEnd())) {
      const end = regexEnd(source, i);
      i = end === -1 ? i + 1 : end;
    } else {
      if (templateDepths.length > 0 && ch === '{') templateDepths[templateDepths.length - 1] += 1;
      if (templateDepths.length > 0 && ch === '}') {
        if (templateDepths[templateDepths.length - 1] === 0) {
          templateDepths.pop();
          inTemplate = true;
        } else {
          templateDepths[templateDepths.length - 1] -= 1;
        }
      }
      i += 1;
    }
  }

  return inTemplate || templateDepths.length > 0 ? null : comments;
}

function scanVue(source) {
  const comments = [];
  const blocks = /(<script\b[^>]*>)([\s\S]*?)<\/script>/g;
  for (let match = blocks.exec(source); match; match = blocks.exec(source)) {
    const offset = match.index + match[1].length;
    const found = scan(match[2], '.vue');
    if (!found) return null;
    comments.push(...found.map(comment => ({
      ...comment, start: comment.start + offset, end: comment.end + offset,
    })));
  }
  return comments;
}

/** Whole-line comments in `source`, or null when the file cannot be parsed safely. */
function findComments(source, ext) {
  // cgo compiles the comment above `import "C"`, so moving it breaks the build.
  if (ext === '.go' && /^\s*import\s+"C"/m.test(source)) return null;
  return ext === '.vue' ? scanVue(source) : scan(source, ext);
}

const normalize = text => text.split('\n').map(line => line.trim()).join('\n');

function isAdjacent(source, left, right) {
  return /^\r?\n[ \t]*$/.test(source.slice(left.end, right.start));
}

function groupRuns(source, comments) {
  return comments.reduce((groups, comment) => {
    const last = groups[groups.length - 1];
    const joins = last && last.kind === 'line' && comment.kind === 'line'
      && !last.directive && !comment.directive
      && last.existing === comment.existing
      && isAdjacent(source, last, comment);
    if (!joins) return [...groups, comment];
    return [...groups.slice(0, -1), { ...last, end: comment.end, text: source.slice(last.start, comment.end) }];
  }, []);
}

function nextCodeLine(source, comment, comments) {
  const following = comments.find(other => other.start > comment.start && isAdjacent(source, comment, other));
  if (following) return nextCodeLine(source, following, comments);
  const start = lineEndOf(source, comment.end) + 1;
  return source.slice(start, lineEndOf(source, start)).trim();
}

function isDocComment(source, comment, comments, ext) {
  if (comment.text.split('\n').length > MAX_DOC_LINES) return false;
  const next = nextCodeLine(source, comment, comments);
  if (ext === '.go') return GO_EXPORTED.test(next);
  return /^(?:\/\*\*|\/\/\/)/.test(comment.text) && DECLARATION.test(next);
}

function isOnlyBlockContent(source, comment) {
  return /\{\s*$/.test(source.slice(0, comment.start)) && /^\s*\}/.test(source.slice(comment.end));
}

function isShortLine(comment) {
  return comment.kind === 'line' && !comment.text.includes('\n') && comment.text.length <= MAX_KEPT_LENGTH;
}

/**
 * Splits comments into those that stay and those over the limit.
 * `baseline` is the last committed source: anything already in it always stays.
 * Returns null when either version cannot be parsed safely.
 */
function findExcess(source, ext, { baseline = '', limit = DEFAULT_LIMIT } = {}) {
  const found = findComments(source, ext);
  const previous = findComments(baseline, ext);
  if (!found || !previous) return null;

  const known = new Set(previous.map(comment => normalize(comment.text)));
  const groups = groupRuns(source, found.map(comment => ({
    ...comment,
    existing: known.has(normalize(comment.text)),
    directive: DIRECTIVE.test(comment.text),
  })));

  const counted = groups.filter(comment => !comment.existing
    && !comment.directive
    && !isDocComment(source, comment, groups, ext)
    && !isOnlyBlockContent(source, comment));
  const kept = new Set(counted.filter(isShortLine).slice(0, limit));
  return counted.filter(comment => !kept.has(comment));
}

/** Removes the given whole-line comments and leaves every other byte untouched. */
function removeComments(source, comments) {
  return [...comments].sort((a, b) => b.start - a.start).reduce((text, comment) => {
    const before = text.slice(0, lineStartOf(text, comment.start));
    const after = text.slice(Math.min(lineEndOf(text, comment.end) + 1, text.length));
    const leavesDoubleBlank = (before === '' || /\n[ \t]*\r?\n$/.test(before)) && /^[ \t]*\r?\n/.test(after);
    return before + (leavesDoubleBlank ? after.replace(/^[ \t]*\r?\n/, '') : after);
  }, source);
}

/** Converts raw comment text to plain Markdown prose. */
function toProse(text) {
  return text
    .replace(/^\/\*+[ \t]?/, '')
    .replace(/\s*\*+\/$/, '')
    .split('\n')
    .map(line => line.replace(/^\s*(?:\/{2,}|#|\*(?!\*))[ \t]?/, '').trimEnd())
    .join('\n')
    .trim();
}

module.exports = {
  DEFAULT_LIMIT,
  findComments,
  findExcess,
  isSupported,
  removeComments,
  resolveLimit,
  toProse,
};
