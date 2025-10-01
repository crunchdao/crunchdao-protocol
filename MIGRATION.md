# Monorepo Structure Migration

This document details the refactoring of the CrunchDAO Protocol repository to a better structured monorepo.

## Migration Steps

### Phase 1: Structure Preparation

- Created `packages/` folder & moved `lib/` to `packages/crunch-client/` with dedicated `package.json` for `@crunchdao/crunch-client`
- Created dedicated package `@crunchdao/programs` (private, not published to npm) & configured automatic copy of Anchor-generated files
- Replaced all relative imports for `@crunchdao/programs`

### Phase 2: Package Consolidation

- Created `tsconfig.base.json` at root to share TypeScript config
- Moved CLI packages to `packages/` (admin-cli, coordinator-cli, cruncher-cli)
- Created `@crunchdao/shared-cli` package from `cli/shared/`
- Updated all tsconfig.json files to extend from base config
- Moved `app/` utilities to `shared-cli` package
- Updated all imports to use package references instead of relative paths
- Fixed TypeScript errors across all packages (errors were previously silent due to complex tsconfig)

### Phase 3: Circular Dependency Resolution

- Identified circular dependency between `shared-cli` and `crunch-client`
- Moved SDK-appropriate utilities from `shared-cli` to `crunch-client/utils`
- Fixed all test imports to use package references

### Phase 4: Export Simplification

- Removed intermediate barrel export files
- Updated index.ts to export directly from service files
- Created constants.ts for shared constants
- Simplified import paths for SDK consumers

### Phase 5: Dependency Optimization

- Eliminated duplicate dependencies between root and packages
- Moved package-specific dependencies to their respective packages
- Centralized common dependencies at root level
- Each package now declares only its direct dependencies
- Removed @marinade.finance/marinade-ts-sdk due to Solana dependency conflicts

### Phase 6: Build System Enhancement

- Added unified build commands for all packages
- Created `build:packages` to build all TypeScript packages
- Added `build:all` for complete project build
- Fixed import issues with @coral-xyz/anchor in shared-cli

### Phase 7: CI/CD and Publishing Configuration

- Updated CI/CD workflows for monorepo structure
- Fixed `ci-release` command to use `build:all`
- Configured NPM publishing:
  - coordinator-cli: public access
  - admin-cli, cruncher-cli, crunch-client: restricted access
  - shared-cli, programs: private (not published)
- Verified changesets configuration

### Phase 8: Documentation Cleanup

- Simplified README with clear monorepo structure
- Created LAUNCH_CRUNCH.md for competition setup
- Identified obsolete ./cli directory for future removal
