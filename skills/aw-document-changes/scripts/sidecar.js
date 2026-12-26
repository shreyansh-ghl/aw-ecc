'use strict';

const fs = require('fs');
const path = require('path');
const { findExcess, isSupported, removeComments, resolveLimit, toProse } = require('./comments');
const { committedSource } = require('./git');

/** Path of the Markdown doc that sits next to a code file. */
function sidecarPathFor(filePath) {
  return path.join(path.dirname(filePath), `${path.basename(filePath, path.extname(filePath))}.md`);
}

/** Adds notes under the file's section, keeping everything already in the doc. */
function mergeNotes(existing, fileName, notes) {
  const heading = `## Notes from \`${fileName}\``;
  const base = existing.trim() ? existing.trimEnd() : `# ${path.basename(fileName, path.extname(fileName))}`;
  const fresh = [...new Set(notes)].filter(note => note && !base.includes(note));
  if (fresh.length === 0) return `${base}\n`;

  const addition = fresh.join('\n\n');
  const headingAt = `\n${base}\n`.indexOf(`\n${heading}\n`);
  if (headingAt === -1) return `${base}\n\n${heading}\n\n${addition}\n`;

  const nextHeading = base.indexOf('\n## ', headingAt + heading.length);
  if (nextHeading === -1) return `${base}\n\n${addition}\n`;
  return `${base.slice(0, nextHeading).trimEnd()}\n\n${addition}\n${base.slice(nextHeading)}\n`;
}

/** Comments the agent added beyond the limit; empty when compliant or unparseable. */
function excessComments(filePath, source = fs.readFileSync(filePath, 'utf8')) {
  if (!isSupported(filePath)) return [];
  const ext = path.extname(filePath).toLowerCase();
  const limit = resolveLimit();
  const upperBound = findExcess(source, ext, { limit });
  if (!upperBound || upperBound.length === 0) return [];
  return findExcess(source, ext, { limit, baseline: committedSource(filePath) }) || [];
}

/** Plans moving excess comments to the sidecar doc, or null when nothing moves. */
function planRelocation(filePath) {
  const source = fs.readFileSync(filePath, 'utf8');
  const excess = excessComments(filePath, source);
  if (excess.length === 0) return null;

  const sidecarPath = sidecarPathFor(filePath);
  const existing = fs.existsSync(sidecarPath) ? fs.readFileSync(sidecarPath, 'utf8') : '';
  return {
    filePath,
    sidecarPath,
    movedCount: excess.length,
    source: removeComments(source, excess),
    sidecar: mergeNotes(existing, path.basename(filePath), excess.map(comment => toProse(comment.text))),
  };
}

module.exports = { excessComments, mergeNotes, planRelocation, sidecarPathFor };
