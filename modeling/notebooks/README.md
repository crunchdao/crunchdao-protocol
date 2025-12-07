# CrunchDAO Modeling Notebooks

This directory contains interactive Jupyter notebooks for simulating and analyzing CrunchDAO protocol emissions.

## Notebooks

### 1. `tokenomics_simulation.ipynb`
**Original fund budget simulation**

Demonstrates the 52-week rolling window fund budget system:
- Adding emissions to fund budgets
- FIFO spending mechanism
- Automatic expiration of unspent emissions after 52 weeks
- Visualization of balance evolution over 100 weeks

**Use Cases:**
- Understanding fund budget mechanics
- Testing expiration behavior
- Analyzing spending strategies

---

### 2. `coordinator_pool_simulation.ipynb` ⭐ **NEW**
**Complete coordinator pool emissions simulation**

A comprehensive 100-epoch simulation featuring:
- 2 coordinators with different delegation profiles
- Dynamic delegation changes over time
- Effective stake calculations (CES/TES)
- All emission bucket tracking (crunch fund, coordinator rewards, delegator rewards)
- **NEW Section 9**: Impact analysis comparing different delegator stake levels

**Sections:**
1. Initialize pool and configuration
2. Set initial delegations for 2 coordinators
3. Calculate effective stakes
4. Run 100-epoch simulation with delegation changes
5. Visualize effective stakes over time
6. Visualize fund balances over time (6 subplots)
7. Compare total cumulative emissions
8. Export results to CSV
9. **NEW: Delegator Stake Impact Analysis** 🎯
   - Compares 3 scenarios: Low (500K), Medium (2M), High (5M) delegator stake
   - Shows impact on all fund buckets over 52 weeks
   - Includes detailed statistics and growth percentages
   - Visualizes crunch fund growth comparison

**Key Features:**
- Uses exact on-chain logic via Rust bindings
- Demonstrates emission distribution proportional to effective stake
- Shows impact of delegation changes on emissions
- Analyzes coordinator strategy (self-stake vs delegator stake)

**Use Cases:**
- Strategic planning for coordinators
- Understanding how to maximize emissions
- Testing different delegation strategies
- Forecasting long-term emissions
- Analyzing self-stake requirements

---

## Quick Start

### Installation

```bash
# From the modeling directory
pip install -e ".[dev]"
```

Or use the setup script:
```bash
./setup.sh
```

### Running Notebooks

```bash
# Start Jupyter
jupyter notebook notebooks/

# Or use Jupyter Lab
jupyter lab notebooks/
```

### In Google Colab or Cloud Notebooks

```python
# First cell: Install package
!pip install git+https://github.com/crunchdao/protocol.git#subdirectory=modeling

# Then use normally
from crunch_modeling import CoordinatorPool, DelegationState, pct_to_frac64
```

---

## New: Section 9 - Delegator Stake Impact Analysis

This section answers the key question: **"How much more emissions do I get if I attract more delegators?"**

### What It Simulates

Three parallel scenarios with the same coordinator (300K self-stake):
- **Low**: 500K delegator stake
- **Medium**: 2M delegator stake
- **High**: 5M delegator stake

Each runs for 52 weeks (1 year), tracking all fund buckets.

### Visualizations

1. **Crunch Fund Growth**: Line chart comparing crunch fund accumulation
2. **All Fund Buckets**: 4-panel comparison of crunch, coordinator, delegator, and total balances
3. **Detailed Statistics**: Table showing final balances and percentage improvements

### Key Insights Shown

1. **Emission Growth**: Going from 500K → 5M delegators increases emissions by ~560%
2. **Effective Stake Impact**: Shows exact CES calculation for each scenario
3. **Self-Stake Limitation**: Demonstrates why self-stake should ≥ delegator stake
4. **Crunch Fund Availability**: Shows competition budget available at each level
5. **Coordinator Strategy**: Optimal balance between self-stake and attracting delegators

### Example Output

```
DETAILED SCENARIO COMPARISON (Week 52)
================================================================================

Scenario     Delegator Stake        CES    Crunch Fund  Coordinator   Delegator       Total
Low (500K)              0.5M    800,000        416,000      624,000    166,400   1,206,400
Medium (2M)             2.0M  2,300,000      1,196,000    1,794,000    478,400   3,468,400
High (5M)               5.0M  5,300,000      2,756,000    4,134,000  1,102,400   7,992,400

EMISSION GROWTH:
   Going from 500K → 2M delegators increases emissions by +187.5%
   Going from 500K → 5M delegators increases emissions by +562.4%
   Going from 2M → 5M delegators increases emissions by +130.5%
```

---

## Configuration Parameters

All notebooks use realistic protocol parameters:

```python
BASE_EMISSION = 1_000_000 * CRNCH_DECIMALS      # 1M CRNCH per epoch
MAX_EFFECTIVE_STAKE = 10_000_000 * CRNCH_DECIMALS  # 10M CRNCH cap
MIN_SELF_STAKE = 10_000 * CRNCH_DECIMALS        # 10K CRNCH minimum
MIN_ACTIVE_STAKE = 50_000 * CRNCH_DECIMALS      # 50K CRNCH minimum
COORDINATOR_FUND_PCT = 30%                       # To treasury
STAKER_FUND_PCT = 10%                           # To treasury
```

**Emission Config (per coordinator):**
- Coordinator: 50% (default)
- Staker: 40% (default)
- Crunch Fund: 10% (default)

---

## Effective Stake Formula

The key formula that drives all emissions:

```
CES = min(max_effective_stake, other_stake + min(self_stake, other_stake))
```

**Why this formula?**
1. **Incentivizes self-stake**: Coordinators must maintain self-stake ≥ other stake
2. **Rewards growth**: More delegators = more effective stake
3. **Caps maximum**: Prevents single coordinator from dominating
4. **Alignment**: Coordinators have skin in the game

---

## Customization

### Running Your Own Scenarios

```python
# Modify delegation amounts
self_stake_1 = 1_000_000 * CRNCH_DECIMALS  # 1M self-stake
other_stake_1 = 5_000_000 * CRNCH_DECIMALS  # 5M other stake

# Change number of epochs
NUM_EPOCHS = 260  # 5 years

# Adjust emission configuration
config = CoordinatorEmissionConfig(
    coordinator_pct=pct_to_frac64(40),  # 40% instead of 50%
    staker_pct=pct_to_frac64(50),       # 50% instead of 40%
    crunch_fund_pct=pct_to_frac64(10)   # Keep 10%
)
pool.set_emission_config(idx, config)
```

### Adding More Coordinators

```python
# Add as many as needed (max 215)
for i in range(10):
    coordinator = f"111111111111111111111111111111{i:02d}"
    idx = pool.add_coordinator(coordinator)
    pool.set_self_delegation_state(idx, DelegationState(random_self_stake, 0))
    pool.set_delegation_state(idx, DelegationState(random_other_stake, 0))
```

---

## Exporting Results

All notebooks export results to CSV:

```python
df.to_csv('my_simulation_results.csv', index=False)
```

Use these CSVs for:
- Further analysis in Excel/Google Sheets
- Dashboard integration
- Long-term forecasting models
- Presentation materials

---

## Troubleshooting

### Notebook doesn't run
- Make sure you activated the virtual environment: `source .venv/bin/activate`
- Reinstall: `maturin develop --release`

### Import errors
```python
# If imports fail, reinstall in notebook
!pip install git+https://github.com/crunchdao/protocol.git#subdirectory=modeling
```

### Plots don't show
```python
# Add to first cell
%matplotlib inline
```

---

## Next Steps

1. **Run the notebooks** - Start with `coordinator_pool_simulation.ipynb`
2. **Experiment** - Change parameters and see the impact
3. **Extend** - Add your own scenarios and analyses
4. **Share** - Export results and share insights with your team

For more documentation, see:
- `../README_COORDINATOR_POOL.md` - Complete API documentation
- `../DISTRIBUTION.md` - How to share this package
- `../QUICKSTART_INSTALL.md` - Installation guide for users
