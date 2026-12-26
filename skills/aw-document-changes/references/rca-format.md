# RCA Note Format

Write `RCA-<short-title>.md` in the module that owns the failing code, next to its changelog. Use a kebab-case title of up to 48 characters.

Write one only when the session established a root cause, for example through `/aw:investigate`. Skip it for features, refactors and fixes whose cause was obvious. If a note for the same incident exists, update it.

```markdown
# RCA: cross-tenant contact read

## Cause

The contact list handler read `locationId` from the request body, so a caller could name another location.

## Fix

The handler now takes `locationId` from the JWT.

## Prevention

A test asserts that a mismatched location is denied.
```

Lead with the mechanism, not the timeline. Leave out customer data, tokens and secrets.
