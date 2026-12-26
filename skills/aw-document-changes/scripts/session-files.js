'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { isSupported } = require('./comments');
const { isIgnored, repoRoot } = require('./git');

const WRITE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit']);
const SKIPPED_SEGMENT = /[\\/](?:node_modules|dist|build|coverage|vendor|\.git)[\\/]/;

/** Stable session id from a hook payload, or null when the harness sends none. */
function sessionIdOf(input) {
  const id = input.session_id || input.conversation_id;
  return typeof id === 'string' && id ? id.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-64) : null;
}

function ledgerPath(sessionId) {
  return path.join(os.tmpdir(), `aw-document-changes-${sessionId}.jsonl`);
}

function parseJsonLines(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return [];
  return fs.readFileSync(filePath, 'utf8').split('\n').flatMap(line => {
    try {
      const entry = JSON.parse(line);
      return entry && typeof entry === 'object' ? [entry] : [];
    } catch {
      // A blank or half-written line carries no entry.
      return [];
    }
  });
}

/** Appends one record. Appending keeps parallel hook processes from losing writes. */
function appendRecord(sessionId, record) {
  fs.appendFileSync(ledgerPath(sessionId), `${JSON.stringify(record)}\n`, { mode: 0o600 });
}

function writesInTranscript(transcriptPath) {
  return parseJsonLines(transcriptPath)
    .flatMap(entry => (entry.message && Array.isArray(entry.message.content) ? entry.message.content : []))
    .filter(block => block && block.type === 'tool_use' && WRITE_TOOLS.has(block.name) && block.input)
    .map(block => block.input.file_path);
}

function isEligible(filePath) {
  return isSupported(filePath)
    && !SKIPPED_SEGMENT.test(filePath)
    && fs.existsSync(filePath)
    && repoRoot(path.dirname(filePath)) !== null
    && !isIgnored(filePath);
}

/**
 * Every code file the agent wrote in this session.
 * The ledger covers subagents and Cursor; the transcript covers resumed sessions.
 */
function sessionFiles(input) {
  const sessionId = sessionIdOf(input);
  const tracked = sessionId ? parseJsonLines(ledgerPath(sessionId)).map(record => record.file) : [];
  const written = writesInTranscript(input.transcript_path);
  return [...new Set([...tracked, ...written])]
    .filter(filePath => typeof filePath === 'string' && path.isAbsolute(filePath))
    .filter(isEligible);
}

function contentHash(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

/** True when the agent was already asked about this exact file content. */
function wasPrompted(sessionId, filePath) {
  const hash = contentHash(filePath);
  return parseJsonLines(ledgerPath(sessionId))
    .some(record => record.prompted === filePath && record.hash === hash);
}

function markPrompted(sessionId, filePath) {
  appendRecord(sessionId, { prompted: filePath, hash: contentHash(filePath) });
}

module.exports = { appendRecord, ledgerPath, markPrompted, sessionFiles, sessionIdOf, wasPrompted };
