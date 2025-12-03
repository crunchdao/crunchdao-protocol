# Git Hooks

This directory contains Git hooks for the CrunchDAO Protocol repository.

## Setup

To enable these hooks, run the setup script:

```bash
./.githooks/setup.sh
```

This configures Git to use hooks from this directory instead of `.git/hooks/`.

## Available Hooks

### pre-commit

Runs before each commit to ensure code quality:

1. **Linting** - Runs `yarn lint:fix` to check and auto-fix ESLint errors
2. **Formatting** - Runs `yarn format` to format TypeScript/JavaScript and Rust code
3. **IDL Sync** - Copies IDL and types files when Rust programs are modified
4. **Restaging** - Restages files modified by formatting

#### Behavior

- **Fails** if linting cannot be fixed automatically
- **Auto-fixes** formatting issues and restages files
- **Copies** IDL/types files from `target/` to `packages/programs/src/` when Rust changes detected
- **Fast** - Only copies IDL files, doesn't rebuild (run `anchor build` manually when needed)

#### Skipping the Hook

If you need to skip the pre-commit hook (not recommended):

```bash
git commit --no-verify
```

## Disabling Hooks

To disable these hooks and return to default Git hooks:

```bash
git config --unset core.hooksPath
```

## Manual Installation

If the setup script doesn't work, manually configure:

```bash
git config core.hooksPath .githooks
```
