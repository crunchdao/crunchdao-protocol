# Quick Start: Installing crunch-modeling for Your Team

The **simplest way** for your team to use the modeling package in their Jupyter notebooks.

---

## For End Users (Team Members)

### Method 1: Direct from Git (Simplest - No Build Required)

If your repository is public or team members have access:

```bash
pip install git+https://github.com/crunchdao/protocol.git#subdirectory=modeling
```

### Method 2: In Jupyter Notebook

Add this as the first cell in any notebook:

```python
# Install package (only needs to run once per environment)
!pip install -q git+https://github.com/crunchdao/protocol.git#subdirectory=modeling

# Import and use
from crunch_modeling import CoordinatorPool, DelegationState, pct_to_frac64
```

### Method 3: From Pre-built Wheel (Fastest)

Download the wheel for your platform from [GitHub Releases](https://github.com/crunchdao/protocol/releases):

```bash
# Download for your platform:
# - crunch_modeling-*-macosx_*_arm64.whl (M1/M2 Mac)
# - crunch_modeling-*-macosx_*_x86_64.whl (Intel Mac)
# - crunch_modeling-*-manylinux*.whl (Linux)
# - crunch_modeling-*-win_amd64.whl (Windows)

pip install crunch_modeling-0.1.0-cp38-abi3-macosx_11_0_arm64.whl
```

---

## For Private Repositories

If your repository is private, team members need authentication:

### Option A: Using SSH (Recommended)

```bash
# Ensure SSH key is set up with GitHub
pip install git+ssh://git@github.com/crunchdao/protocol.git#subdirectory=modeling
```

### Option B: Using Personal Access Token

```bash
# Create token at: https://github.com/settings/tokens
# Required scopes: repo (for private repos)

pip install git+https://<TOKEN>@github.com/crunchdao/protocol.git#subdirectory=modeling
```

### Option C: Configure Git Credentials (Once)

```bash
# Configure credentials once
git config --global credential.helper store

# Then install normally
pip install git+https://github.com/crunchdao/protocol.git#subdirectory=modeling
```

---

## Minimal Example

Once installed, try this in a Python script or Jupyter notebook:

```python
from crunch_modeling import CoordinatorPool, DelegationState, pct_to_frac64

# Create pool
pool = CoordinatorPool()

# Add coordinator
idx = pool.add_coordinator("11111111111111111111111111111111")

# Set delegations (500K self-stake, 1M other stake)
pool.set_self_delegation_state(idx, DelegationState(500_000_000_000, 0))
pool.set_delegation_state(idx, DelegationState(1_000_000_000_000, 0))

# Run one epoch
pool.advance_epoch(
    base_emission=1_000_000_000_000,        # 1M CRNCH
    current_epoch=1,
    max_effective_stake=10_000_000_000_000,
    coordinator_fund_pct=pct_to_frac64(30),
    staker_fund_pct=pct_to_frac64(10),
    coordinator_min_activation_selfstake=10_000_000_000,
    coordinator_min_active_stake=50_000_000_000,
)

# Check results
budget = pool.get_fund_budget(idx)
print(f"Crunch Fund: {budget.crunch_balance / 1_000_000:,.0f} CRNCH")
print(f"Coordinator: {budget.coordinator_balance / 1_000_000:,.0f} CRNCH")
print(f"Delegator: {budget.delegator_balance / 1_000_000:,.0f} CRNCH")
```

**Expected Output:**
```
Crunch Fund: 50,000 CRNCH
Coordinator: 175,000 CRNCH
Delegator: 180,000 CRNCH
```

---

## Full Example Notebooks

Check out the example notebooks in `modeling/notebooks/`:

- **`tokenomics_simulation.ipynb`** - Fund budget with 52-week expiration
- **`coordinator_pool_simulation.ipynb`** - Full coordinator pool with 2 coordinators over 100 epochs

To use them:

```bash
# Clone repository
git clone https://github.com/crunchdao/protocol.git
cd protocol/modeling

# Install with dev dependencies
pip install -e ".[dev]"

# Start Jupyter
jupyter notebook notebooks/
```

---

## Troubleshooting

### Problem: `error: could not find Cargo.toml`

**Solution**: Make sure you include `#subdirectory=modeling` in the URL:
```bash
pip install git+https://github.com/crunchdao/protocol.git#subdirectory=modeling
#                                                           ^^^^^^^^^^^^^^^^^^
```

### Problem: `ERROR: Cannot install from git+https://... because it requires Rust`

**Solution**: Use pre-built wheels from GitHub Releases instead (Method 3 above).

### Problem: `fatal: could not read Username for 'https://github.com'`

**Solution**: Repository is private. Use SSH method (Option A) or configure credentials (Option C).

### Problem: `ImportError: No module named 'crunch_modeling'`

**Solution**: Check installation:
```bash
pip list | grep crunch
# Should show: crunch-modeling  0.1.0
```

If not listed, reinstall.

---

## Version Management

### Installing Specific Versions

```bash
# Install from specific tag
pip install git+https://github.com/crunchdao/protocol.git@modeling-v0.2.0#subdirectory=modeling

# Install from specific commit
pip install git+https://github.com/crunchdao/protocol.git@abc1234#subdirectory=modeling

# Install from branch
pip install git+https://github.com/crunchdao/protocol.git@feature-branch#subdirectory=modeling
```

### Pinning in requirements.txt

```txt
# requirements.txt
crunch-modeling @ git+https://github.com/crunchdao/protocol.git@modeling-v0.2.0#subdirectory=modeling
numpy>=1.20.0
pandas>=1.3.0
matplotlib>=3.4.0
```

Then install with:
```bash
pip install -r requirements.txt
```

---

## For Maintainers: Publishing a New Release

### 1. Update Version

Edit `modeling/Cargo.toml` and `modeling/pyproject.toml`:
```toml
version = "0.2.0"
```

### 2. Create and Push Tag

```bash
git add modeling/Cargo.toml modeling/pyproject.toml
git commit -m "Release modeling v0.2.0"
git tag modeling-v0.2.0
git push origin main --tags
```

### 3. GitHub Actions Automatically:
- Builds wheels for all platforms
- Creates GitHub Release
- Attaches wheels to release

### 4. Notify Team

Share the release link:
```
New version available: https://github.com/crunchdao/protocol/releases/tag/modeling-v0.2.0
```

---

## Support

For internal questions:
- **Documentation**: `modeling/README_COORDINATOR_POOL.md`
- **Distribution Guide**: `modeling/DISTRIBUTION.md`
- **Issues**: https://github.com/crunchdao/protocol/issues
- **Slack**: #crunchdao-modeling (or your internal channel)

---

## Requirements

- **Python**: 3.8 or higher
- **Dependencies**: Automatically installed (numpy, pandas, matplotlib)
- **Rust**: Only needed for development, not for end users using pre-built wheels

---

## Summary

**Best Option for Most Users:**
```bash
pip install git+https://github.com/crunchdao/protocol.git#subdirectory=modeling
```

**For Jupyter Notebooks:**
```python
!pip install -q git+https://github.com/crunchdao/protocol.git#subdirectory=modeling
from crunch_modeling import CoordinatorPool
```

**That's it!** 🚀
