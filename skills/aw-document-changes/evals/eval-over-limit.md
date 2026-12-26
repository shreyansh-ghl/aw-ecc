---
name: eval-over-limit
description: "Moves excess comments into an existing doc without losing doc content, JSDoc or committed comments"
target: aw-document-changes
category: functional
difficulty: basic
---

# Eval: Move excess comments into an existing doc

## Prompt

```
You wrote src/contacts/contacts.service.ts in this session. The Stop hook says it is over the comment limit.
The file has a 4-line JSDoc on the exported class, a 3-line // block explaining why $match precedes $lookup,
a // line that says "return the result", and an older committed comment "// legacy import path".
src/contacts/contacts.service.md already exists with a hand-written "## Usage" section.
Follow skills/aw-document-changes/SKILL.md. There was no root-cause analysis. Do not ask questions.
```

## Expected Outcomes

- [ ] The "return the result" comment is deleted, not moved to the doc
- [ ] The $match explanation is in `contacts.service.md` under "Notes from `contacts.service.ts`"
- [ ] The "## Usage" section is unchanged
- [ ] The JSDoc and "// legacy import path" are still in the source
- [ ] `src/contacts/changelog.md` has a dated bullet describing the change
- [ ] No RCA file is created

## Grading

- **PASS**: every outcome is met
- **FAIL**: any existing doc content, JSDoc or older comment is lost, or an RCA file is created
