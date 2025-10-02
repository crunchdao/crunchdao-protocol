# Updating Packages

This guide explains how to update and release packages in the CrunchDAO Protocol monorepo.

## Overview

We use [Changesets](https://github.com/changesets/changesets) to manage package versions and releases. This ensures proper versioning and generates changelogs automatically.

## Steps to Update Packages

Follow these 3 simple steps:

### 1. Create a changeset

After making your changes, create a changeset:

```bash
yarn changeset
```

This will prompt you to:
- Select which packages have changed
- Choose the version bump type (patch, minor, major)
- Write a summary of your changes

### 2. Update versions

Apply the changesets to update package versions:

```bash
yarn version-packages
```

This command:
- Consumes all changesets in `.changeset/`
- Updates package versions in `package.json` files
- Updates dependencies between workspace packages
- Generates/updates CHANGELOG.md files

### 3. Build and publish

Build all packages and publish them to NPM:

```bash
yarn release
```

This command:
- Runs `yarn build:all` to build everything
- Publishes updated packages to NPM
- Requires NPM_TOKEN for authentication

## Important Notes

- **Changesets are cumulative**: You can add multiple changesets before releasing
- **Version bumps follow semver**: 
  - Patch (1.0.0 → 1.0.1): Bug fixes
  - Minor (1.0.0 → 1.1.0): New features (backwards compatible)
  - Major (1.0.0 → 2.0.0): Breaking changes
- **CI/CD Integration**: The release workflow in GitHub Actions handles publishing automatically when changesets are merged to main

## Package Access Levels

- `@crunchdao/coordinator-cli`: Public package
- `@crunchdao/admin-cli`: Private package (restricted)
- `@crunchdao/cruncher-cli`: Private package (restricted)
- `@crunchdao/crunch-client`: Private package (restricted)