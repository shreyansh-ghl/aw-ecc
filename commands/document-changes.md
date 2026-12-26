---
name: aw:document-changes
description: "Move excess code comments into docs beside the file and update module changelogs. Use when code the agent wrote is over-commented, or to document finished work."
argument-hint: "[files...] [--dry-run] — defaults to the files changed in this repo"
status: active
stage: build
internal_skill: aw-document-changes
---

# Document Changes

Keep comments in code short, and put longer explanations in docs beside it.

## Usage

```
/aw:document-changes                         → files changed in this repo
/aw:document-changes src/contacts/a.service.ts → only the named files
/aw:document-changes --dry-run               → report what would move, write nothing
```

## Execution

1. Load the `aw:aw-document-changes` skill and follow it. Without a skill loader, read `~/.aw-ecc/skills/aw-document-changes/SKILL.md`.
2. Prefer the files you wrote in this session. If you use the changed-files default, run `--dry-run` first, because the repo may hold the user's own uncommitted work.
3. Finish with the report format from the skill.

The same check runs on its own when the agent stops. See the skill for the limit and how to turn it off.
