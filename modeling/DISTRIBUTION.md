# Distribution Guide: Publishing crunch-modeling for Internal Use

This guide covers multiple ways to distribute the `crunch-modeling` package to your team.

---

## Option 1: AWS CodeArtifact (Recommended for AWS Users)

AWS CodeArtifact is a fully managed artifact repository service.

### Setup (One-time)

```bash
# 1. Create repository
aws codeartifact create-repository \
    --domain crunchdao \
    --repository crunch-modeling \
    --description "Internal CrunchDAO modeling package"

# 2. Create domain (if not exists)
aws codeartifact create-domain --domain crunchdao

# 3. Connect to PyPI upstream (for dependencies)
aws codeartifact associate-external-connection \
    --domain crunchdao \
    --repository crunch-modeling \
    --external-connection public:pypi
```

### Publishing (Maintainer)

```bash
cd modeling

# 1. Build wheels for multiple platforms
maturin build --release --target x86_64-unknown-linux-gnu
maturin build --release --target aarch64-apple-darwin
maturin build --release --target x86_64-apple-darwin

# 2. Get AWS CodeArtifact token
export CODEARTIFACT_TOKEN=$(aws codeartifact get-authorization-token \
    --domain crunchdao \
    --query authorizationToken \
    --output text)

# 3. Configure twine
pip install twine

# 4. Upload to CodeArtifact
twine upload \
    --repository-url https://crunchdao-ACCOUNT_ID.d.codeartifact.REGION.amazonaws.com/pypi/crunch-modeling/ \
    -u aws \
    -p $CODEARTIFACT_TOKEN \
    target/wheels/*.whl
```

### Installing (End Users)

```bash
# 1. Configure pip to use CodeArtifact
aws codeartifact login \
    --tool pip \
    --domain crunchdao \
    --repository crunch-modeling

# 2. Install package
pip install crunch-modeling

# OR in Jupyter notebook:
# !pip install crunch-modeling
```

---

## Option 2: Private PyPI Server (devpi)

Lightweight self-hosted PyPI server.

### Setup (One-time, on internal server)

```bash
# Install devpi
pip install devpi-server devpi-web

# Initialize server
devpi-init

# Start server
devpi-server --start --host 0.0.0.0 --port 3141

# Create index
devpi use http://localhost:3141
devpi user -c crunchdao password=SECRET
devpi login crunchdao --password SECRET
devpi index -c crunchdao/prod bases=root/pypi
```

### Publishing (Maintainer)

```bash
cd modeling

# 1. Build wheels
maturin build --release

# 2. Configure devpi client
pip install devpi-client
devpi use https://your-devpi-server.com/crunchdao/prod
devpi login crunchdao

# 3. Upload
devpi upload --from-dir target/wheels/
```

### Installing (End Users)

```bash
# Add to pip config (~/.pip/pip.conf):
[global]
index-url = https://your-devpi-server.com/crunchdao/prod/+simple/

# Then install normally:
pip install crunch-modeling
```

---

## Option 3: Direct from Private Git Repository

Simplest option if you have a private GitHub/GitLab repo.

### Setup (One-time)

Ensure your repository is accessible to team members (SSH keys or tokens).

### Publishing (Maintainer)

```bash
# Just commit and push!
git add .
git commit -m "Release v0.2.0"
git tag v0.2.0
git push origin main --tags
```

### Installing (End Users)

#### Option A: Via pip with Git URL

```bash
# Install from main branch
pip install git+https://github.com/crunchdao/protocol.git#subdirectory=modeling

# Install specific version
pip install git+https://github.com/crunchdao/protocol.git@v0.2.0#subdirectory=modeling

# In requirements.txt:
crunch-modeling @ git+https://github.com/crunchdao/protocol.git@v0.2.0#subdirectory=modeling
```

#### Option B: With SSH (for private repos)

```bash
pip install git+ssh://git@github.com/crunchdao/protocol.git#subdirectory=modeling
```

**Note**: Users must have Rust toolchain installed, as this builds from source.

---

## Option 4: Pre-built Wheels on Shared Storage

Good for air-gapped environments or simple distribution.

### Setup (One-time)

Set up a shared location:
- S3 bucket
- Internal file server
- Shared network drive

### Publishing (Maintainer)

```bash
cd modeling

# 1. Build for multiple platforms
maturin build --release --target x86_64-unknown-linux-gnu
maturin build --release --target x86_64-apple-darwin
maturin build --release --target aarch64-apple-darwin

# 2. Upload to S3
aws s3 cp target/wheels/ s3://crunchdao-packages/crunch-modeling/0.2.0/ --recursive

# OR copy to network share
cp target/wheels/*.whl /mnt/shared/packages/crunch-modeling/
```

### Installing (End Users)

#### Option A: Direct download and install

```bash
# Download wheel for your platform
wget https://your-s3-bucket.s3.amazonaws.com/crunch-modeling/0.2.0/crunch_modeling-0.2.0-cp38-abi3-macosx_11_0_arm64.whl

# Install
pip install crunch_modeling-0.2.0-cp38-abi3-macosx_11_0_arm64.whl
```

#### Option B: Configure pip to use custom index

```bash
# If you set up a simple HTTP server serving the wheels directory
pip install crunch-modeling --index-url https://your-server.com/packages/simple/
```

---

## Option 5: GitHub Releases (Simple & Free)

Use GitHub's release feature to distribute pre-built wheels.

### Publishing (Maintainer)

```bash
cd modeling

# 1. Build wheels
maturin build --release

# 2. Create GitHub release
gh release create v0.2.0 \
    --title "Release 0.2.0" \
    --notes "New coordinator pool simulations" \
    target/wheels/*.whl
```

### Installing (End Users)

```bash
# Download wheel from GitHub releases page
# Then install locally
pip install crunch_modeling-0.2.0-cp38-abi3-macosx_11_0_arm64.whl
```

---

## Recommended Setup for Your Use Case

Based on typical company needs, I recommend:

### For Small Teams (< 10 people)
**→ Option 3: Direct from Git**
- Simplest setup
- No infrastructure needed
- Automatic version control

### For Medium Teams (10-50 people)
**→ Option 2: devpi on internal server**
- Fast local caching
- No cloud dependencies
- Pre-built wheels (no Rust required for users)

### For Large Teams / Enterprise
**→ Option 1: AWS CodeArtifact**
- Fully managed
- Integrated with AWS IAM
- Automatic dependency resolution
- Multi-region support

---

## Quick Start: Git Installation (Easiest)

### 1. Update pyproject.toml

```toml
[project]
name = "crunch-modeling"
version = "0.2.0"
requires-python = ">=3.8"
dependencies = [
    "numpy>=1.20.0",
    "pandas>=1.3.0",
    "matplotlib>=3.4.0",
]

[project.optional-dependencies]
dev = [
    "jupyter>=1.0.0",
    "ipython>=7.0.0",
]
```

### 2. Users install with:

```bash
pip install git+https://github.com/crunchdao/protocol.git#subdirectory=modeling
```

### 3. In Jupyter notebooks:

```python
# First cell:
!pip install -q git+https://github.com/crunchdao/protocol.git#subdirectory=modeling

# Then use:
from crunch_modeling import CoordinatorPool
```

---

## Building Multi-Platform Wheels

To support all team members' platforms:

```bash
# Install cross-compilation tools
rustup target add x86_64-unknown-linux-gnu
rustup target add aarch64-apple-darwin
rustup target add x86_64-apple-darwin
rustup target add x86_64-pc-windows-msvc

# Build for all platforms
maturin build --release --target x86_64-unknown-linux-gnu  # Linux
maturin build --release --target x86_64-apple-darwin        # Intel Mac
maturin build --release --target aarch64-apple-darwin       # M1/M2 Mac
maturin build --release --target x86_64-pc-windows-msvc     # Windows
```

**Note**: Cross-compilation may require additional setup. Use GitHub Actions CI/CD for automated multi-platform builds.

---

## Version Management Best Practices

### Semantic Versioning

```
v0.1.0 -> v0.2.0  (new features)
v0.2.0 -> v0.2.1  (bug fixes)
v0.2.1 -> v1.0.0  (breaking changes)
```

### Update Version

Edit `modeling/Cargo.toml`:
```toml
[package]
version = "0.2.0"
```

### Tag releases

```bash
git tag -a v0.2.0 -m "Add coordinator pool simulation"
git push origin v0.2.0
```

---

## CI/CD with GitHub Actions

Create `.github/workflows/release-modeling.yml`:

```yaml
name: Release Modeling Package

on:
  push:
    tags:
      - 'modeling-v*'

jobs:
  build:
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]

    runs-on: ${{ matrix.os }}

    steps:
      - uses: actions/checkout@v3

      - uses: actions/setup-python@v4
        with:
          python-version: '3.11'

      - uses: dtolnay/rust-toolchain@stable

      - name: Build wheels
        uses: PyO3/maturin-action@v1
        with:
          working-directory: modeling
          args: --release --out dist

      - name: Upload wheels to release
        uses: softprops/action-gh-release@v1
        with:
          files: modeling/dist/*.whl
```

Then release with:
```bash
git tag modeling-v0.2.0
git push origin modeling-v0.2.0
```

---

## Troubleshooting

### Users don't have Rust installed

→ Use pre-built wheels (Options 1, 2, or 4)

### Cross-platform compatibility issues

→ Build wheels for all platforms in CI/CD

### Dependency conflicts

→ Use virtual environments and pin versions in requirements.txt

### Private repository access

→ Use SSH keys or personal access tokens with appropriate scopes

---

## Support & Documentation

For internal users, provide:
1. **Installation guide** (this document)
2. **Example notebooks** (already in `modeling/notebooks/`)
3. **API documentation** (generate with `pdoc` or `sphinx`)
4. **Internal Slack/Teams channel** for support

Example API docs generation:
```bash
pip install pdoc3
pdoc --html crunch_modeling --output-dir docs/
```
