#!/usr/bin/env node
/**
 * PostToolUse hook: records each code file the agent writes, including writes made
 * by subagents, so the document-changes Stop hook can check all of them.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { isSupported } = require('../../skills/aw-document-changes/scripts/comments');
const { appendRecord, sessionIdOf } = require('../../skills/aw-document-changes/scripts/session-files');

function run(rawInput) {
  try {
    const input = JSON.parse(rawInput || '{}');
    const filePath = (input.tool_input && input.tool_input.file_path) || input.file_path || input.path;
    const sessionId = sessionIdOf(input);
    if (sessionId && typeof filePath === 'string' && path.isAbsolute(filePath) && isSupported(filePath)) {
      appendRecord(sessionId, { file: filePath });
    }
  } catch (error) {
    process.stderr.write(`[Hook] document-changes-track: ${error.message}\n`);
  }
  return '';
}

if (require.main === module) {
  process.stdout.write(run(fs.readFileSync(0, 'utf8')));
}

module.exports = { run };
