# NPM Versioning and Publication Workflow

## 🚀 Quick Start

### For Developers

1. **Make your code changes**
2. **Create a changeset** (required for version updates):
   ```bash
   yarn changeset
   ```
3. **Commit everything together** and create your PR

### What Happens Next?

When your PR is merged to `main`:
- A bot automatically creates a "Version Packages" PR
- Merging that PR publishes to NPM
- GitHub releases are created with changelogs

### Testing with Pre-releases

Add a `pre-release` label to your PR to automatically publish beta versions for testing.

## 💡 Key Concepts

### What's a Changeset?
A small file that tracks what changed and how to version it. Without it, no version update happens.

### Linked Packages
Some packages always version together:
- SDK + Programs (core functionality)
- All CLI tools (consistent experience)

### Manual Release Trigger
Besides automatic releases on merge, you can manually trigger via GitHub Actions tab → "Release Packages" → Run workflow.
This can be useful for debugging Github Actions.

## 📚 Details

### Workflow Files
- **`.github/workflows/release.yml`** - Main release automation
- **`.github/workflows/pre-release.yml`** - Beta/test versions

### Configuration
- **`.changeset/config.json`** - Controls versioning behavior
- **`@changesets/changelog-github`** - Adds PR links to changelogs (already installed)
