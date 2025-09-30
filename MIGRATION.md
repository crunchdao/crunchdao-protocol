# Monorepo Structure Migration

This document details the refactoring of the CrunchDAO Protocol repository to a better structured monorepo.

## Migration Steps

### Phase 1: Structure Preparation

- Created `packages/` folder
- Moved `lib/` to `packages/crunch-client/` with dedicated `package.json` for `@crunchdao/crunch-client`
- Created dedicated package `@crunchdao/programs` (private, not published to npm) & configured automatic copy of Anchor-generated files
- Replaced all relative imports for `@crunchdao/programs`
