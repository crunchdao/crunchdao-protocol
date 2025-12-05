# Coordinator Pool Simulation

This directory now includes comprehensive Python bindings for the CrunchDAO coordinator-pool program, enabling high-fidelity emissions simulations in Jupyter notebooks.

## What's New

### Python Bindings (Rust → Python)

The following classes are now available in Python:

#### Core Classes

- **`CoordinatorPool`**: Main pool state with 215 coordinator slots
  - `add_coordinator(pubkey)`: Register a coordinator
  - `add_delegation(idx, amount, is_self)`: Add delegation (updates delta)
  - `remove_delegation(idx, amount, is_self)`: Remove delegation (updates delta)
  - `advance_epoch(...)`: Process epoch and distribute emissions
  - `get_delegation_state(idx)`: Get other delegations for a coordinator
  - `get_self_delegation_state(idx)`: Get self-delegations for a coordinator
  - `calculate_coordinator_effective_stake(idx, max)`: Calculate CES
  - `calculate_base_emission_effective_stake(...)`: Calculate total TES
  - `get_fund_budget(idx)`: Get fund budget for a coordinator
  - `is_active_coordinator(idx, min_active, min_self)`: Check if coordinator is active

- **`DelegationState`**: Tracks delegation amounts per epoch
  - `total_delegation`: Current total delegation at epoch start
  - `delta_delegation`: Pending changes applied at epoch end

- **`CoordinatorEmissionConfig`**: Per-coordinator emission split configuration
  - `coordinator_pct`: % to coordinator (default: 50%)
  - `staker_pct`: % to stakers (default: 40%)
  - `crunch_fund_pct`: % to DAO treasury (default: 10%)

- **`FundBudget`**: 52-week rolling window budget tracking
  - `crunch_balance`, `coordinator_balance`, `delegator_balance`: Current balances
  - `add_emissions(...)`: Add weekly emissions
  - `deduct_*_balance(amount)`: Spend from budget (FIFO)
  - `expire_old_emissions()`: Remove emissions >52 weeks old
  - `get_event(num)`: Get specific emission event

- **`FundBudgetEvent`**: Individual emission record
  - `epoch`, `crunch_emission`, `coordinator_emission`, `delegator_emission`
  - `crunch_spent`, `coordinator_spent`, `delegator_spent`
  - `*_unspent()` methods

- **`EmissionBuckets`**: Result of emission distribution calculation
  - `coordinator_fund`: To DAO treasury from coordinator portion
  - `staker_fund`: To DAO treasury from staker portion
  - `crunch_fund`: To DAO treasury from crunch portion
  - `coordinator_emission`: To coordinator rewards
  - `staker_emission`: To staker rewards

#### Helper Functions

- **`pct_to_frac64(percentage)`**: Convert 0-100% to frac64 format
- **`frac64_to_pct(frac64_value)`**: Convert frac64 to 0-100%
- **`calculate_coordinator_emission(tes, ces, emission)`**: Calculate proportional emission
- **`frac64_multiplier()`**: Get the FRAC_64_MULTIPLIER constant (10^9)

## Installation

```bash
cd modeling
./setup.sh  # Automated setup
# OR
maturin develop --release  # Manual build
```

## Usage

### Quick Example

```python
from crunch_modeling import (
    CoordinatorPool,
    DelegationState,
    CoordinatorEmissionConfig,
    pct_to_frac64,
)

# Create pool
pool = CoordinatorPool()

# Add coordinator
idx = pool.add_coordinator("11111111111111111111111111111111")

# Set initial delegations
pool.set_self_delegation_state(idx, DelegationState(500_000_000_000, 0))  # 500K CRNCH
pool.set_delegation_state(idx, DelegationState(1_000_000_000_000, 0))    # 1M CRNCH

# Advance epoch
pool.advance_epoch(
    base_emission=1_000_000_000_000,       # 1M CRNCH
    current_epoch=1,
    max_effective_stake=10_000_000_000_000, # 10M cap
    coordinator_fund_pct=pct_to_frac64(30),  # 30%
    staker_fund_pct=pct_to_frac64(10),       # 10%
    coordinator_min_activation_selfstake=10_000_000_000,  # 10K
    coordinator_min_active_stake=50_000_000_000,          # 50K
)

# Get results
budget = pool.get_fund_budget(idx)
print(f"Crunch Fund: {budget.crunch_balance / 1_000_000} CRNCH")
print(f"Coordinator Rewards: {budget.coordinator_balance / 1_000_000} CRNCH")
print(f"Delegator Rewards: {budget.delegator_balance / 1_000_000} CRNCH")
```

### Full Notebook Example

See `notebooks/coordinator_pool_simulation.ipynb` for a complete 100-epoch simulation with:
- 2 coordinators with different delegation profiles
- Dynamic delegation changes during simulation
- Effective stake calculations and visualizations
- Emission distribution tracking
- Comprehensive plots of all fund balances over time

## Key Concepts

### Effective Stake Formula

```
CES = min(max_effective_stake, other_stake + min(self_stake, other_stake))
```

This incentivizes coordinators to:
1. Maintain self-stake ≥ other stake for maximum effective stake
2. Attract delegators (increases other_stake)

### Coordinator Active Requirements

A coordinator is active if:
- `self_stake > coordinator_min_activation_selfstake` (e.g., 10K CRNCH)
- `other_stake > coordinator_min_active_stake` (e.g., 50K CRNCH)

### Emission Distribution Flow

1. **Calculate Total Effective Stake (TES)**: Sum of all active coordinators' CES
2. **For each active coordinator**:
   - Calculate share: `coordinator_emission = base_emission * (CES / TES)`
   - Split by CoordinatorEmissionConfig (50% coordinator, 40% staker, 10% crunch)
   - Apply treasury percentages (coordinator_fund_pct, staker_fund_pct)
3. **Add to Fund Budgets**: Track with 52-week expiration

### Emission Buckets Breakdown

For a coordinator receiving 100K CRNCH (using default config):
- **Coordinator portion** (50K):
  - 30% to treasury (coordinator_fund_pct) = 15K
  - 70% to rewards (coordinator_emission) = 35K
- **Staker portion** (40K):
  - 10% to treasury (staker_fund_pct) = 4K
  - 90% to rewards (staker_emission) = 36K
- **Crunch Fund** (10K): All to DAO treasury

**Total**: 35K coordinator rewards + 36K staker rewards + 29K treasury = 100K

## Constants

```python
CRNCH_DECIMALS = 1_000_000           # 6 decimals
FRAC_64_MULTIPLIER = 1_000_000_000   # Fixed-point math (10^9)
MAX_COORDINATORS = 215                # Max coordinator slots
MAX_EVENTS = 52                       # 52-week rolling window
```

## Architecture

This implementation uses a **hybrid Rust-Python architecture**:

- **Rust Core** (`modeling/src/lib.rs`): PyO3 bindings wrapping the exact on-chain logic from `programs/coordinator-pool/`
- **Python Layer** (coming soon): High-level simulation utilities, schedule builders, scenario runners
- **Notebooks** (`modeling/notebooks/`): Interactive analysis and visualization

### Why This Approach?

✅ **Single Source of Truth**: Simulations use identical logic to on-chain contracts
✅ **Performance**: Compiled Rust for core calculations
✅ **Accuracy**: Guaranteed correctness with FIFO, expiration, overflow checks
✅ **Flexibility**: Easy Python iteration for forecasting and scenarios

## Next Steps

1. **Run the simulation notebook**: Open `notebooks/coordinator_pool_simulation.ipynb` in Jupyter
2. **Experiment with parameters**: Try different delegation amounts, emission configs, etc.
3. **Extend simulations**: Add more coordinators, test expiration, model seasons

## Troubleshooting

**Build errors?**
```bash
# Ensure Rust toolchain is installed
rustup update

# Clean rebuild
cd modeling
rm -rf target/ .venv/
./setup.sh
```

**Invalid pubkey errors?**
- Coordinator pubkeys must be valid base58-encoded Solana addresses
- For testing, use: `"11111111111111111111111111111111"` (valid dummy address)

**Import errors?**
```bash
# Ensure virtual environment is activated
source modeling/.venv/bin/activate

# Reinstall
maturin develop --release
```
