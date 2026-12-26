---
name: aw-document-changes
description: "Keep code comments concise and move longer explanations into docs. Use when the document-changes Stop hook reports files over the comment limit, when the user asks to clean up or extract code comments, or when finished work needs a module changelog or RCA note."
trigger: when the document-changes Stop hook reports files, when the user asks to reduce or extract code comments, or says /aw:document-changes
invocation: auto
---

# Document Changes

Generated code tends to arrive with tutorial-style comments that go stale because nothing checks them. This skill keeps the comments a reader needs in the code, and moves the rest to a Markdown doc beside the file. An existing doc is extended, never replaced.

## When to Use

- The Stop hook lists files that are over the comment limit
- The user runs `/aw:document-changes`, or asks to trim, extract or document comments
- Finished work needs a module `changelog.md` entry
- The session established a root cause that is worth an `RCA-<short-title>.md`

Skip it for docs-only edits and for files you did not write.

## What counts toward the limit

The limit is **one new short comment per file** (one line, up to 100 characters). Only comments added since the last commit count, so comments that were already committed are never moved.

These always stay and do not count: doc comments of up to 15 lines on declarations, tool directives, license headers, trailing comments, and a comment that is the only content of a block. The full list is in [comment-rules.md](references/comment-rules.md).

## Steps

### 1. Edit the comments first

For each file, delete comments that restate the code and shorten doc comments that read like tutorials. The script moves text as it is, so anything you leave ends up in the docs.

```typescript
// WRONG: narrates the code
// Get the location from the request
// Then query the contacts collection
// Finally return the result
const contacts = await this.repo.findByLocation(auth.locationId)

// RIGHT: one line of intent the code cannot show
// locationId comes from the JWT; the request body is not trusted.
const contacts = await this.repo.findByLocation(auth.locationId)
```

### 2. Move the rest

Run the script on the files you wrote. The Stop hook message has this command filled in.

```bash
node <skill-dir>/scripts/apply-document-changes.js --dry-run src/contacts/contacts.service.ts

node <skill-dir>/scripts/apply-document-changes.js \
  --summary "Scoped contact listing to the JWT location so callers cannot read other locations." \
  src/contacts/contacts.service.ts
```

Name the files. With none, the script uses every changed file in the repo, which can include the user's own uncommitted work.

### 3. Tidy the docs

Notes land under a heading for the source file, in `<filename>.md` beside it:

```markdown
## Notes from `contacts.service.ts`

The $match stage runs first so the location filter can use the index before $lookup.
```

Rewrite moved text so it reads as documentation. If the module already explains the topic in another doc, merge the note there instead.

### 4. Changelog and RCA

`--summary` adds a dated bullet to the `changelog.md` of each module that owns the files. Describe the effect of the change, not "updated files". See [changelog-format.md](references/changelog-format.md).

Write an RCA note by hand, and only if a root cause was found. See [rca-format.md](references/rca-format.md).

## The hook

| Hook | Event | Purpose |
|---|---|---|
| `post:edit:document-changes-track` | after each file edit | Records code files written by the agent and its subagents |
| `stop:document-changes` | when the agent stops | Checks every recorded file and sends the agent back once if any is over the limit |

It asks only once for the same file content, so you can leave a comment in place when it has a good reason to stay.

| Setting | Effect |
|---|---|
| `AW_DOCUMENT_CHANGES_LIMIT=3` | Allow three new short comments per file |
| `ECC_DISABLED_HOOKS=stop:document-changes` | Turn the check off |

## Checklist

- [ ] Only files from this session were changed. Fail if the user's other work was touched.
- [ ] No comment restates the code, and exported symbols still have their doc comments.
- [ ] Existing docs kept their content. Fail if earlier notes disappeared.
- [ ] The changelog says what changed for a reader. Fail if it only lists files.
- [ ] No secrets, tokens or customer data in any doc.
- [ ] The repo's formatter, linter and tests still pass on the edited files.

## Output Format

```markdown
# Document changes

- Comments moved: `contacts.service.ts` → `contacts.service.md` (2)
- Changelogs: `src/contacts/changelog.md`
- RCA: none
```

## References

- [comment-rules.md](references/comment-rules.md): what stays, what moves, supported languages
- [changelog-format.md](references/changelog-format.md): where changelogs go and how entries look
- [rca-format.md](references/rca-format.md): when and how to write an RCA note
