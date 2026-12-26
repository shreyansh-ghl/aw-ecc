# Changelog Format

## Where entries go

The script updates `changelog.md` in every nested module that owns a changed file:

1. Direct children of `apps/`, `libs/`, `packages/` and `src/`
2. Directories with a `package.json`, `nest-cli.json`, `pyproject.toml`, `go.mod` or `pubspec.yaml`

The repo root is used only when no nested module owns the file. Otherwise every pull request would edit the same root file and conflict. An existing `CHANGELOG.md` is reused whatever its letter case.

## Entry shape

```markdown
# Changelog

## 2026-09-11

- Scoped contact search to the JWT location so users cannot read other locations' rows. (`contacts.service.ts`)
```

## Rules

- One bullet per reason for change, not one per file.
- Say what changed for a user or operator.
- Do not rewrite older entries.
- Leave out secrets, customer data and raw stack traces.
- If a release tool generates the module's changelog, omit `--summary` and leave that file alone.
