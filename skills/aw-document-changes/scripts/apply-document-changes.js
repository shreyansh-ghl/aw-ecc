#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { parseArgs } = require('util');
const { isSupported } = require('./comments');
const { changedFiles } = require('./git');
const { planChangelogs } = require('./module-docs');
const { planRelocation } = require('./sidecar');

function localDate(now = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Moves excess comments to sidecar docs and, when a summary is given, records it
 * in each owning module's changelog. Uses the repo's changed files when none are named.
 */
function applyDocumentChanges({ cwd = process.cwd(), files = [], summary = '', dryRun = false } = {}) {
  const requested = files.length > 0 ? files.map(file => path.resolve(cwd, file)) : changedFiles(cwd);
  const missing = requested.filter(file => !fs.existsSync(file));
  if (missing.length > 0) throw new Error(`File not found: ${missing.join(', ')}`);

  const targets = [...new Set(requested)].filter(isSupported);
  const write = (target, content) => {
    if (!dryRun) fs.writeFileSync(target, content);
  };

  const comments = targets.flatMap(filePath => {
    const plan = planRelocation(filePath);
    if (!plan) return [];
    // The doc is written first so a failure can never lose the comment text.
    write(plan.sidecarPath, plan.sidecar);
    write(plan.filePath, plan.source);
    return [{ file: plan.filePath, doc: plan.sidecarPath, moved: plan.movedCount }];
  });

  const changelogs = summary && targets.length > 0
    ? planChangelogs(targets, { date: localDate(), summary })
    : [];
  changelogs.forEach(entry => write(entry.path, entry.content));

  return { dryRun, checked: targets, comments, changelogs: changelogs.map(entry => entry.path) };
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      cwd: { type: 'string' },
      summary: { type: 'string' },
      'dry-run': { type: 'boolean' },
    },
  });
  const report = applyDocumentChanges({
    cwd: values.cwd,
    files: positionals,
    summary: values.summary,
    dryRun: values['dry-run'],
  });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`document-changes: ${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { applyDocumentChanges };
