# Distribution Guide

## Current State: Source Distribution

This package is currently a **source distribution**, meaning:

✓ **What works:**
- Clone repo → `uv sync` → builds from source
- Development workflow
- Full control over compilation

❌ **What requires Rust:**
- All installations currently build the Rust extension
- Users must have Rust toolchain installed
- Slower first install (compilation time)

## Distribution Options

### Option 1: PyPI Publication (Recommended)

**Best for:** Public distribution, easy installation

```bash
# One-time setup
pip install maturin twine

# Build wheels for all platforms (use CI/CD for this)
maturin build --release

# For multi-platform builds, use GitHub Actions with maturin-action
# See: https://github.com/PyO3/maturin-action

# Publish to PyPI
maturin publish --username __token__ --password $PYPI_TOKEN
```

**Users can then install with:**
```bash
pip install crunch-modeling  # No Rust needed!
```

**Benefits:**
- No Rust required for end users
- Fast installation (pre-built binaries)
- Automatic platform detection (Linux, macOS, Windows)
- Standard Python packaging

**CI/CD Example (GitHub Actions):**
```yaml
name: Build and Publish

on:
  release:
    types: [created]

jobs:
  build-wheels:
    runs-on: ${{ matrix.os }}
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]
    steps:
      - uses: actions/checkout@v4
      - uses: PyO3/maturin-action@v1
        with:
          command: build
          args: --release --out dist
      - uses: actions/upload-artifact@v3
        with:
          name: wheels
          path: dist

  publish:
    needs: build-wheels
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v3
      - uses: PyO3/maturin-action@v1
        with:
          command: upload
          args: --skip-existing dist/*
```

### Option 2: GitHub Releases

**Best for:** Internal/team use, versioned distributions

```bash
# Build wheel for your platform
uv run maturin build --release

# Wheel created at:
# target/wheels/crunch_modeling-0.1.0-cp38-abi3-macosx_11_0_arm64.whl

# Attach to GitHub release manually or via CLI:
gh release create v0.1.0 target/wheels/*.whl
```

**Users install from release:**
```bash
# macOS ARM64
pip install https://github.com/crunchdao/protocol/releases/download/v0.1.0/crunch_modeling-0.1.0-cp38-abi3-macosx_11_0_arm64.whl

# Linux x86_64
pip install https://github.com/crunchdao/protocol/releases/download/v0.1.0/crunch_modeling-0.1.0-cp38-abi3-manylinux_2_17_x86_64.whl
```

**Benefits:**
- Version control
- No PyPI account needed
- Good for private repos

**Limitations:**
- Must build for each platform
- Manual URL specification
- Not auto-discoverable

### Option 3: Keep Source Distribution (Current)

**Best for:** Active development, internal teams

**Current workflow:**
```bash
git clone <repo>
cd modeling
uv sync --extra dev  # Builds from source
```

**Benefits:**
- Always up-to-date with latest code
- Full development environment
- No pre-build step needed

**Requirements:**
- Users must have Rust installed
- Build time on first install (~1-2 minutes)
- Platform-specific build

## Comparison

| Aspect | PyPI | GitHub Releases | Source |
|--------|------|----------------|--------|
| **Rust Required** | ❌ No | ❌ No | ✅ Yes |
| **Build Time** | Fast | Fast | Slow (first time) |
| **Easy Install** | ✅ Best | ⚠️ Manual URL | ⚠️ Needs Rust |
| **Public Access** | ✅ Yes | ⚠️ If public repo | ✅ Yes |
| **Version Control** | ✅ Yes | ✅ Yes | Git-based |
| **Setup Effort** | Medium | Low | None |

## Recommendations

### For Public Projects
→ **Use PyPI** with CI/CD for multi-platform builds

### For Internal Teams
→ **GitHub Releases** or **Source Distribution**

### For Active Development
→ **Source Distribution** (current setup)

## Migration Path

### Step 1: Test Local Build
```bash
uv run maturin build --release
ls target/wheels/
```

### Step 2: Set Up CI/CD
Add GitHub Actions workflow (see example above)

### Step 3: Publish
```bash
# Test on TestPyPI first
maturin publish --repository testpypi

# Then to PyPI
maturin publish
```

### Step 4: Update Installation Docs
Change README from:
```bash
uv sync --extra dev
```

To:
```bash
pip install crunch-modeling
```

## Current Wheel Info

Local build creates:
```
target/wheels/crunch_modeling-0.1.0-cp38-abi3-macosx_11_0_arm64.whl
```

- **Platform**: macOS 11.0+ on ARM64 (M1/M2/M3)
- **Python**: 3.8+ (abi3 = stable ABI)
- **Size**: ~417 KB

To build for other platforms, use CI/CD or cross-compilation.
