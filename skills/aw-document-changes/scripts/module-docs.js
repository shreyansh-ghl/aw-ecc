'use strict';

const fs = require('fs');
const path = require('path');
const { repoRoot } = require('./git');

const MODULE_MARKERS = ['package.json', 'nest-cli.json', 'pyproject.toml', 'go.mod', 'pubspec.yaml'];
const MODULE_PARENTS = new Set(['apps', 'libs', 'packages', 'src']);

function isModuleRoot(directory) {
  return MODULE_PARENTS.has(path.basename(path.dirname(directory)))
    || MODULE_MARKERS.some(marker => fs.existsSync(path.join(directory, marker)));
}

/**
 * Module directories that own a file, nearest first.
 * The repo root is returned only when no nested module owns the file.
 */
function findModuleRoots(filePath) {
  const start = path.dirname(fs.realpathSync(filePath));
  const top = fs.realpathSync(repoRoot(start) || start);
  const roots = [];
  for (let current = start; current !== top && current !== path.dirname(current); current = path.dirname(current)) {
    if (isModuleRoot(current)) roots.push(current);
  }
  return roots.length > 0 ? roots : [top];
}

function changelogPathFor(moduleRoot) {
  const existing = fs.readdirSync(moduleRoot).find(name => name.toLowerCase() === 'changelog.md');
  return path.join(moduleRoot, existing || 'changelog.md');
}

/** Adds one dated bullet, reusing today's heading when it already exists. */
function mergeChangelog(existing, { date, summary, files }) {
  const bullet = `- ${summary} (${files.map(file => `\`${file}\``).join(', ')})`;
  if (existing.includes(bullet)) return existing;
  const heading = `## ${date}`;
  const lines = (existing.trim() ? existing : '# Changelog\n').split('\n');

  const today = lines.findIndex(line => line.trim() === heading);
  if (today !== -1) {
    const at = lines[today + 1] === '' ? today + 2 : today + 1;
    return [...lines.slice(0, at), bullet, ...lines.slice(at)].join('\n');
  }
  const firstEntry = lines.findIndex(line => line.startsWith('## '));
  const at = firstEntry === -1 ? lines.length : firstEntry;
  const before = lines.slice(0, at).join('\n').trimEnd();
  const after = lines.slice(at).join('\n');
  return `${before}\n\n${heading}\n\n${bullet}\n${after ? `\n${after}` : ''}`;
}

/** Plans one changelog write per module that owns the given files. */
function planChangelogs(files, { date, summary }) {
  const byRoot = files.reduce((map, filePath) => findModuleRoots(filePath).reduce(
    (inner, root) => new Map(inner).set(root, [...(inner.get(root) || []), filePath]), map), new Map());
  return [...byRoot].map(([root, owned]) => {
    const target = changelogPathFor(root);
    const existing = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
    const names = owned.map(filePath => path.relative(root, fs.realpathSync(filePath)));
    return { path: target, content: mergeChangelog(existing, { date, summary, files: names }) };
  });
}

module.exports = { findModuleRoots, mergeChangelog, planChangelogs };
