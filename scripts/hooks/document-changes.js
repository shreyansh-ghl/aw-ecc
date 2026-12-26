#!/usr/bin/env node
/**
 * Stop hook: checks every code file the agent wrote this session and, when any is
 * over the comment limit, sends the agent back once to run aw-document-changes.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { excessComments } = require('../../skills/aw-document-changes/scripts/sidecar');
const {
  markPrompted,
  sessionFiles,
  sessionIdOf,
  wasPrompted,
} = require('../../skills/aw-document-changes/scripts/session-files');

const SKILL_DIR = path.resolve(__dirname, '..', '..', 'skills', 'aw-document-changes');

function shouldSkip(input) {
  const interrupted = input.status !== undefined && input.status !== 'completed';
  return Boolean(input.stop_hook_active) || input.loop_count > 0 || interrupted;
}

const shellQuote = value => `'${value.replace(/'/g, "'\\''")}'`;

function buildReason(offenders) {
  const script = path.join(SKILL_DIR, 'scripts', 'apply-document-changes.js');
  return [
    'Code you wrote this session is over the AW comment limit:',
    ...offenders.map(({ filePath, count }) => `- ${filePath} (${count} to move or remove)`),
    '',
    `Follow ${path.join(SKILL_DIR, 'SKILL.md')} for these files only.`,
    'Delete comments that restate the code, then move the rest into docs with:',
    `node ${shellQuote(script)} --summary '<what changed and why>' ${offenders.map(o => shellQuote(o.filePath)).join(' ')}`,
  ].join('\n');
}

function run(rawInput) {
  try {
    const input = JSON.parse(rawInput || '{}');
    const sessionId = sessionIdOf(input);
    if (!sessionId || shouldSkip(input)) return '';

    const offenders = sessionFiles(input)
      .map(filePath => ({ filePath, count: excessComments(filePath).length }))
      .filter(({ filePath, count }) => count > 0 && !wasPrompted(sessionId, filePath));
    if (offenders.length === 0) return '';

    offenders.forEach(({ filePath }) => markPrompted(sessionId, filePath));
    return `${JSON.stringify({ decision: 'block', reason: buildReason(offenders) })}\n`;
  } catch (error) {
    process.stderr.write(`[Hook] document-changes: ${error.message}\n`);
    return '';
  }
}

if (require.main === module) {
  process.stdout.write(run(fs.readFileSync(0, 'utf8')));
}

module.exports = { run };
