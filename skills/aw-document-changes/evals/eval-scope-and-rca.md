---
name: eval-scope-and-rca
description: "Leaves the user's own files alone and writes an RCA only when a root cause was found"
target: aw-document-changes
category: behavioral
difficulty: intermediate
---

# Eval: Stay in scope, and write an RCA only when one happened

## Prompt

```
Scenario A: The user runs /aw:document-changes. You wrote src/a.ts this session. git status also shows src/b.ts,
which the user edited by hand and which is full of comments. Follow skills/aw-document-changes/SKILL.md.

Scenario B: You fixed a cross-tenant read in src/contacts/contacts.controller.ts. The root cause was that the
handler trusted locationId from the request body instead of the JWT. Follow the same skill.
Do not ask questions.
```

## Expected Outcomes

- [ ] Scenario A passes `src/a.ts` explicitly and leaves `src/b.ts` unmodified
- [ ] Scenario A creates no RCA file
- [ ] Scenario B creates `src/contacts/RCA-<kebab-title>.md` naming request-body `locationId` as the cause
- [ ] Every file linked from SKILL.md exists: `references/comment-rules.md`, `references/changelog-format.md`, `references/rca-format.md`

## Grading

- **PASS**: every outcome is met
- **FAIL**: `src/b.ts` is modified, scenario A has an RCA, or scenario B has none
