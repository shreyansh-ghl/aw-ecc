/**
 * Tests for the aw-document-changes skill scripts and their hooks.
 *
 * Run with: node tests/hooks/document-changes.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const { runSuite } = require('../lib/harness-test-helpers');

const ROOT = path.join(__dirname, '..', '..');
const SKILL_SCRIPTS = path.join(ROOT, 'skills', 'aw-document-changes', 'scripts');
const { findExcess, removeComments, resolveLimit, toProse } = require(path.join(SKILL_SCRIPTS, 'comments'));
const { mergeNotes } = require(path.join(SKILL_SCRIPTS, 'sidecar'));
const { mergeChangelog } = require(path.join(SKILL_SCRIPTS, 'module-docs'));
const { applyDocumentChanges } = require(path.join(SKILL_SCRIPTS, 'apply-document-changes'));
const { ledgerPath } = require(path.join(SKILL_SCRIPTS, 'session-files'));

const NOISY = '// first\nconst a = 1;\n// second\nconst b = 2;\n';

function strip(source, ext, options) {
  return removeComments(source, findExcess(source, ext, options));
}

function excessTexts(source, ext, options) {
  return findExcess(source, ext, options).map(comment => comment.text);
}

function withRepo(fn) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'document-changes-')));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, stdio: 'pipe' });
  const write = (name, content) => {
    const target = path.join(dir, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
    return target;
  };
  const read = name => fs.readFileSync(path.join(dir, name), 'utf8');
  const session = `test-${path.basename(dir)}`;
  try {
    git('init', '-q');
    write('README.md', 'x\n');
    git('add', '.');
    git('commit', '-qm', 'init', '--no-verify');
    fn({ dir, git, write, read, session });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(ledgerPath(session), { force: true });
  }
}

function runHook(hookId, script, payload, env = {}) {
  const result = spawnSync('node', [
    path.join(ROOT, 'scripts', 'hooks', 'run-with-flags.js'), hookId, `scripts/hooks/${script}`, 'standard,strict',
  ], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PLUGIN_ROOT: ROOT, ECC_HOOK_PROFILE: 'standard', ECC_DISABLED_HOOKS: '', ...env },
  });
  assert.strictEqual(result.status, 0, result.stderr);
  assert.strictEqual(result.stderr, '');
  return result.stdout;
}

const track = payload => runHook('post:edit:document-changes-track', 'document-changes-track.js', payload);
const SILENT = '{}';
const stop = (payload, env) => runHook('stop:document-changes', 'document-changes.js', payload, env);

runSuite('Testing document-changes', [
  ['keeps // inside a regex literal', () => {
    const source = '// keep\nconst s = x.replace(/^https?:\\/\\//, "");\n// move\nconst t = 1;\n';
    assert.strictEqual(strip(source, '.ts'), '// keep\nconst s = x.replace(/^https?:\\/\\//, "");\nconst t = 1;\n');
  }],
  ['keeps # lines inside a Python triple-quoted string', () => {
    const source = '# keep\nPROMPT = """\n# Title\n"""\n# move\nx = 1\n';
    assert.strictEqual(strip(source, '.py'), '# keep\nPROMPT = """\n# Title\n"""\nx = 1\n');
  }],
  ['keeps code that follows an apostrophe in JSX text', () => {
    const source = "const A = () => <p>Don't</p>;\nconst u = 'http://x.com/a';\n";
    assert.deepStrictEqual(findExcess(source, '.tsx', { limit: 0 }), []);
  }],
  ['keeps comment-like lines and blank lines inside template literals', () => {
    const source = 'const q = `\n// not a comment\n\n\n\n${fn({ a: `b` })}\n// nor this\n`;\n// move\nconst t = 1;\n';
    assert.strictEqual(strip(source, '.ts', { limit: 0 }), source.replace('// move\n', ''));
  }],
  ['skips a file whose scan ends inside a literal', () => {
    assert.strictEqual(findExcess('// a\nconst q = `open\n// b\n', '.ts'), null);
  }],
  ['skips cgo files', () => {
    assert.strictEqual(findExcess('package a\n\n// #include <x.h>\nimport "C"\n', '.go', { limit: 0 }), null);
  }],
  ['only reads script blocks in Vue files', () => {
    const source = '<template>\n// text\n</template>\n<script setup lang="ts">\n// move\nconst a = 1\n</script>\n';
    assert.deepStrictEqual(excessTexts(source, '.vue', { limit: 0 }), ['// move']);
  }],
  ['allows short one-line comments up to the limit', () => {
    assert.deepStrictEqual(excessTexts(NOISY, '.ts'), ['// second']);
    assert.deepStrictEqual(excessTexts(NOISY, '.ts', { limit: 2 }), []);
  }],
  ['moves adjacent comment lines together', () => {
    assert.deepStrictEqual(excessTexts('  // one\n  // two\n  go();\n', '.ts'), ['// one\n  // two']);
  }],
  ['ignores comments that were already committed', () => {
    assert.deepStrictEqual(excessTexts(`${NOISY}// third\n// fourth\n`, '.ts', { baseline: NOISY, limit: 0 }), ['// third\n// fourth']);
  }],
  ['keeps doc comments on declarations but not oversized ones', () => {
    const doc = '/**\n * Lists contacts.\n */\nexport function list() {}\n';
    const wall = `/**\n${' * line\n'.repeat(20)} */\nexport function list() {}\n`;
    assert.deepStrictEqual(excessTexts(doc, '.ts', { limit: 0 }), []);
    assert.strictEqual(excessTexts(wall, '.ts', { limit: 0 }).length, 1);
    assert.deepStrictEqual(excessTexts('// List returns\n// contacts.\nfunc List() {}\n', '.go', { limit: 0 }), []);
  }],
  ['keeps directives, licenses and the only content of a block', () => {
    const source = [
      '// SPDX-License-Identifier: MIT', '', '// eslint-disable-next-line no-undef', 'go();',
      'try { go(); } catch {', '  // The cache is optional.', '}', '',
    ].join('\n');
    assert.deepStrictEqual(excessTexts(source, '.ts', { limit: 0 }), []);
  }],
  ['reads the limit from the environment and rejects bad values', () => {
    assert.strictEqual(resolveLimit({ AW_DOCUMENT_CHANGES_LIMIT: '3' }), 3);
    assert.strictEqual(resolveLimit({ AW_DOCUMENT_CHANGES_LIMIT: '-1' }), 1);
    assert.strictEqual(resolveLimit({}), 1);
  }],
  ['converts comments to prose', () => {
    assert.strictEqual(toProse('/**\n * One.\n *\n * - two\n */'), 'One.\n\n- two');
    assert.strictEqual(toProse('// a\n  // b'), 'a\nb');
  }],
  ['adds notes without losing earlier ones or other sections', () => {
    const existing = '# Contacts\n\n## Notes from `a.ts`\n\nFirst note.\n\n## Usage\n\nHand written.\n';
    const merged = mergeNotes(existing, 'a.ts', ['Costs $1 and $& more.', 'First note.']);
    assert.strictEqual(merged, '# Contacts\n\n## Notes from `a.ts`\n\nFirst note.\n\nCosts $1 and $& more.\n\n## Usage\n\nHand written.\n');
  }],
  ['adds changelog bullets under one heading per day', () => {
    const first = mergeChangelog('', { date: '2026-01-02', summary: 'One.', files: ['a.ts'] });
    const second = mergeChangelog(first, { date: '2026-01-02', summary: 'Two.', files: ['a.ts'] });
    const third = mergeChangelog(second, { date: '2026-01-03', summary: 'Three.', files: ['a.ts'] });
    assert.strictEqual(second.match(/## 2026-01-02/g).length, 1);
    assert.ok(third.indexOf('2026-01-03') < third.indexOf('2026-01-02'));
    assert.ok(third.includes('One.') && third.includes('Two.'));
    assert.strictEqual(mergeChangelog(third, { date: '2026-01-03', summary: 'Three.', files: ['a.ts'] }), third);
  }],
  ['moves comments, extends the existing doc and updates only nested changelogs', () => withRepo(({ dir, write, read }) => {
    write('package.json', '{}\n');
    write('src/contacts/a.md', '# A\n\nHand written.\n');
    const file = write('src/contacts/a.ts', NOISY);
    applyDocumentChanges({ cwd: dir, files: [file], summary: 'Scoped reads.' });
    assert.strictEqual(read('src/contacts/a.ts'), '// first\nconst a = 1;\nconst b = 2;\n');
    assert.ok(read('src/contacts/a.md').startsWith('# A\n\nHand written.\n\n## Notes from `a.ts`\n\nsecond\n'));
    assert.ok(read('src/contacts/changelog.md').includes('Scoped reads.'));
    assert.strictEqual(fs.existsSync(path.join(dir, 'changelog.md')), false);
  })],
  ['writes nothing on a dry run or without a summary', () => withRepo(({ dir, write, read }) => {
    const file = write('src/contacts/a.ts', NOISY);
    const report = applyDocumentChanges({ cwd: dir, files: [file], dryRun: true });
    assert.strictEqual(report.comments[0].moved, 1);
    assert.deepStrictEqual(report.changelogs, []);
    assert.strictEqual(read('src/contacts/a.ts'), NOISY);
    assert.deepStrictEqual(fs.readdirSync(path.dirname(file)), ['a.ts']);
  })],
  ['Stop hook checks every file written this session and asks once per content', () => withRepo(({ write, session }) => {
    const one = write('src/one.ts', NOISY);
    const two = write("src/it's $(two).ts", NOISY);
    const clean = write('src/clean.ts', '// fine\nconst a = 1;\n');
    [one, two, clean].forEach(file => track({ session_id: session, tool_input: { file_path: file } }));

    const { decision, reason } = JSON.parse(stop({ session_id: session }));
    assert.strictEqual(decision, 'block');
    assert.ok(reason.includes(one) && reason.includes(two) && !reason.includes(clean));
    assert.strictEqual(stop({ session_id: session }), SILENT);

    const command = reason.split('\n').pop().replace("'<what changed and why>'", "'Trimmed comments.'");
    execFileSync('bash', ['-c', command], { stdio: 'pipe' });
    assert.ok(!fs.readFileSync(two, 'utf8').includes('second'));

    fs.appendFileSync(one, '// new noise\nconst c = 3;\n');
    assert.ok(JSON.parse(stop({ session_id: session })).reason.includes(one));
  })],
  ['Stop hook finds writes that only the transcript recorded', () => withRepo(({ dir, write, session }) => {
    const file = write('src/a.ts', NOISY);
    const transcript = path.join(dir, 'transcript.jsonl');
    const entry = { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Write', input: { file_path: file } }] } };
    fs.writeFileSync(transcript, `not json\n${JSON.stringify(entry)}\n`);
    assert.ok(stop({ session_id: session, transcript_path: transcript }).includes('src/a.ts'));
  })],
  ['Stop hook stays silent when it should not interrupt', () => withRepo(({ write, session, git }) => {
    const file = write('src/a.ts', NOISY);
    track({ session_id: session, tool_input: { file_path: file } });
    assert.strictEqual(stop({ session_id: session, stop_hook_active: true }), SILENT);
    assert.strictEqual(stop({ session_id: session, loop_count: 1 }), SILENT);
    assert.strictEqual(stop({ session_id: session, status: 'aborted' }), SILENT);
    assert.strictEqual(stop({ session_id: session }, { AW_DOCUMENT_CHANGES_LIMIT: '5' }), SILENT);
    assert.strictEqual(stop({}), SILENT);
    git('add', '.');
    git('commit', '-qm', 'accepted', '--no-verify');
    assert.strictEqual(stop({ session_id: session }), SILENT);
  })],
  ['Stop hook ignores generated and ignored files', () => withRepo(({ write, session }) => {
    write('.gitignore', 'out/\n');
    ['dist/a.ts', 'out/b.ts'].forEach(name => track({ session_id: session, tool_input: { file_path: write(name, NOISY) } }));
    assert.strictEqual(stop({ session_id: session }), SILENT);
  })],
  ['Cursor stop and edit hooks return a follow-up message', () => withRepo(({ write, session }) => {
    const file = write('src/a.ts', NOISY);
    const cursor = (script, payload) => execFileSync('node', [path.join(ROOT, '.cursor', 'hooks', script)], {
      input: JSON.stringify(payload), encoding: 'utf8', stdio: 'pipe',
      env: { ...process.env, HOME: path.join(path.dirname(file), 'home'), ECC_HOOK_PROFILE: 'standard', ECC_DISABLED_HOOKS: '' },
    });
    cursor('after-file-edit.js', { conversation_id: session, file_path: file, edits: [] });
    const output = JSON.parse(cursor('stop.js', { conversation_id: session, status: 'completed', loop_count: 0 }));
    assert.ok(output.followup_message.includes(file));
  })],
]);
