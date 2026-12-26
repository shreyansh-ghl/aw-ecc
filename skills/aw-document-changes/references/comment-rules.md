# Comment Rules

## Always stays, never counted

| Comment | Why |
|---|---|
| Already in the last commit | Someone chose to keep it; this skill reviews only new comments |
| `/** */` or `///` of up to 15 lines on a declaration | It documents the contract and shows up in editor tooling |
| Go comment on an exported name or package | Go's doc convention |
| Directives (`eslint-disable`, `@ts-expect-error`, `noqa`, `//go:build`, `@swagger`) | Tools act on them |
| License, copyright and SPDX headers | Legal text |
| The only content of a `{ }` block | Removing it leaves an empty block, which linters reject |
| Trailing comments (`foo() // why`) | They cannot be separated from code safely without a full parser |

## Counted

Every other whole-line comment. Adjacent `//` or `#` lines count as one comment and move together, so an explanation is not split. The first short one-line comments, up to the limit, stay in the code.

## Supported files

`.ts` `.tsx` `.js` `.jsx` `.mjs` `.cjs` `.vue` (script blocks) `.py` `.go` `.java` `.kt` `.kts` `.dart` `.swift`

A file is skipped rather than guessed at when the scan ends inside a string or comment, and when Go code uses cgo, because the comment above `import "C"` is compiled.

The hook also skips files outside a git repo, ignored files, and `node_modules`, `dist`, `build`, `coverage` and `vendor`.
