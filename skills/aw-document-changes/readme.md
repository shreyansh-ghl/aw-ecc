# Document Changes

**Short comments in the code. Longer explanations in docs beside it.**

AI agents tend to over-comment. They narrate each line, leave tutorials above functions, and those comments go stale. `aw-document-changes` checks the code an agent writes, removes the noise, and keeps the useful reasoning in a Markdown file next to the code.

It runs on its own in Claude Code and Cursor. You can also run it yourself with `/aw:document-changes`.

## See the difference

**Before:** `contacts.service.ts`

```typescript
// Get the contacts for the location
export const listContacts = (repo: Repo, auth: Auth) =>
  // The location filter has to run before the lookup. It is the only
  // indexed field, so a later filter scans the whole collection.
  repo.aggregate([matchLocation(auth.locationId), lookupOwner()])
```

**After:** `contacts.service.ts`

```typescript
export const listContacts = (repo: Repo, auth: Auth) =>
  repo.aggregate([matchLocation(auth.locationId), lookupOwner()])
```

**And the reasoning is kept:** `contacts.service.md`

```markdown
## Notes from `contacts.service.ts`

The location filter has to run before the lookup. It is the only
indexed field, so a later filter scans the whole collection.
```

The first comment repeated the code, so the agent deleted it. The second explained a decision, so it moved to the doc.

## How it works

```mermaid
flowchart TD
    A[Agent edits a code file] --> B[Tracking hook records the file]
    B --> C[Agent is about to finish]
    C --> D{Any recorded file<br/>over the limit?}
    D -- No --> E[Done]
    D -- Yes --> F[Agent is sent back once<br/>with the file list]
    F --> G[Deletes comments that repeat the code]
    G --> H[Moves useful notes to docs]
    H --> E
```

The agent is asked once per version of a file, so it cannot get stuck in a loop. If it edits the file again, the file is checked again.

## What stays and what goes

Each file may gain **one new short comment**: a single line of up to 100 characters. Only comments added since the last commit count.

| Comment | What happens |
|---|---|
| Repeats what the code says | The agent deletes it |
| Explains a decision, over the limit | Moves to `<filename>.md` |
| Already committed | Stays |
| Doc comment on a declaration, up to 15 lines | Stays |
| `eslint-disable`, `@ts-expect-error` and other tool directives | Stays |
| License or copyright header | Stays |
| Trailing comment, such as `run() // why` | Stays |

If the doc already exists, new notes are added to it and nothing is overwritten. See [comment-rules.md](references/comment-rules.md) for every rule and the supported languages.

## Run it yourself

```text
/aw:document-changes                               files changed in this repo
/aw:document-changes src/contacts/a.service.ts     only the files you name
/aw:document-changes --dry-run                     show what would move, change nothing
```

With no files named, it looks at everything you have changed, including your own uncommitted edits. Use `--dry-run` first if you are not sure.

It can also add an entry to the module's `changelog.md`, and write an RCA note when the session found a root cause.

## Settings

Set these as environment variables.

| Setting | Effect |
|---|---|
| `AW_DOCUMENT_CHANGES_LIMIT=3` | Allow three new short comments per file |
| `ECC_DISABLED_HOOKS=stop:document-changes` | Turn off the automatic check; the command still works |

The check is on for the `standard` and `strict` hook profiles, and off for `minimal`.

## What it can miss

This is a strong nudge, not a guarantee. Keep an eye on comments in code review, because these can get through:

- Trailing comments, Python docstrings, and comments in JSX or Vue templates
- Files written by shell commands instead of the agent's edit tools
- Comments committed before the agent finishes
- Files outside a git repo, and ignored or build output files
- Codex sessions, where the command works but the automatic check does not run

The agent can also leave a comment in place, for example when you asked for exact content.

## Is it safe for my code?

The script removes only whole-line comments and leaves the rest of the file as it was, apart from an extra blank line where a comment used to be. If it cannot read a file reliably, it skips that file. The doc is written before the code changes, so a failure does not lose your notes.

During development, comments were removed in memory from about 17,000 TypeScript, JavaScript and Vue files and 1,500 Python files. The code was unchanged in every one. The other supported languages have had less testing.

## For contributors

| Path | Purpose |
|---|---|
| [SKILL.md](SKILL.md) | Instructions the agent follows |
| [scripts/](scripts) | Finds comments, moves them, and updates docs and changelogs |
| [references/](references) | Comment rules, changelog format and RCA format |
| [evals/](evals) | Scenarios for checking agent behavior |
| [document-changes-track.js](../../scripts/hooks/document-changes-track.js) | Tracking hook, runs after each edit |
| [document-changes.js](../../scripts/hooks/document-changes.js) | Stop hook, runs when the agent finishes |

Run the tests from the repo root:

```bash
node tests/hooks/document-changes.test.js
```
