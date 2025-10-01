# Monorepo Structure Refactoring

This document summarizes the complete refactoring of the CrunchDAO Protocol repository into a well-organized monorepo structure.

## Overview

The migration transformed a complex repository with mixed concerns into a clean monorepo architecture using Yarn workspaces, improving maintainability, dependency management, and developer experience.

## Key Changes

### Repository Structure
```
Before:                          After:
├── lib/                   →     ├── packages/
├── cli/                   →     │   ├── crunch-client/
│   ├── admin-cli.ts       →     │   ├── admin-cli/
│   ├── coordinator-cli.ts →     │   ├── coordinator-cli/
│   └── cruncher-cli.ts    →     │   ├── cruncher-cli/
├── app/                   →     │   ├── shared-cli/       (private)
└── target/types/          →     │   └── programs/         (private, generated)
```

### Major Improvements

1. **Package Organization**
   - Created proper npm packages with dedicated `package.json` files
   - Established clear boundaries between SDK, CLIs, and shared code
   - Automated IDL/types management through `@crunchdao/programs` package

2. **Dependency Management**
   - Centralized common dependencies at root level
   - Eliminated circular dependencies between packages
   - Fixed version conflicts and removed problematic packages

3. **Build System**
   - Unified build commands: `yarn build:all` builds everything
   - Consistent TypeScript configuration with shared `tsconfig.base.json`
   - Proper compilation for each package

4. **Publishing Configuration**
   - Public: `@crunchdao/coordinator-cli`
   - Restricted: `@crunchdao/admin-cli`, `@crunchdao/cruncher-cli`, `@crunchdao/crunch-client`
   - Private: `@crunchdao/shared-cli`, `@crunchdao/programs`

5. **Developer Experience**
   - Simplified imports using package names instead of relative paths
   - Better TypeScript support with proper module resolution
   - Cleaner test setup with consistent imports

## Migration Impact

- **Before**: Complex relative imports (`../../../../../lib/`), silent TypeScript errors, circular dependencies
- **After**: Clean package imports (`@crunchdao/crunch-client`), proper error handling, clear dependency graph
