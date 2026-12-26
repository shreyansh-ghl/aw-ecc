'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 10000, maxBuffer: 32 * 1024 * 1024 });
  return result.status === 0 ? result.stdout : null;
}

/** Absolute repo root for a directory, or null outside a git repo. */
function repoRoot(directory) {
  const root = git(directory, ['rev-parse', '--show-toplevel']);
  return root ? root.trim() : null;
}

/** Last committed content of a file, or an empty string when it is new. */
function committedSource(filePath) {
  return git(path.dirname(filePath), ['show', `HEAD:./${path.basename(filePath)}`]) || '';
}

function isIgnored(filePath) {
  return git(path.dirname(filePath), ['check-ignore', '-q', '--', filePath]) !== null;
}

/** Changed and untracked files in the repo that contains `cwd`. */
function changedFiles(cwd) {
  const root = repoRoot(cwd);
  if (!root) return [];
  const listed = [
    git(root, ['diff', '--name-only', '-z', '--diff-filter=d', 'HEAD']),
    git(root, ['ls-files', '--others', '--exclude-standard', '-z']),
  ];
  return listed
    .flatMap(output => (output || '').split('\0'))
    .filter(Boolean)
    .map(relative => path.join(root, relative))
    .filter(filePath => fs.existsSync(filePath));
}

module.exports = { changedFiles, committedSource, isIgnored, repoRoot };
