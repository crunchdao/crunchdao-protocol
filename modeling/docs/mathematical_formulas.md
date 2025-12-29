# Mathematical Formulas Reference

**Source:** Crunch Tokenomics Design Document
**Purpose:** Exact mathematical formulas for all tokenomics calculations with Python and Rust implementations

---

## 1. Stake Calculations

### 1.1 Coordinator Effective Stake (CES)

The effective stake determines how much of a coordinator's total stake counts toward emission distribution.

**Formula:**
```
CES = min(CMES, DS + min(SS, DS))

Where:
  CMES = Coordinator Max Effective Stake (protocol parameter)
  DS   = Delegated Stake (from all delegators)
  SS   = Self Stake (coordinator's own stake)
```

**Interpretation:**
- Coordinator must match delegated stake with self stake (up to equal amounts)
- Total effective stake is capped at CMES
- This prevents dominance by single large delegator or coordinator

**Python Implementation:**
```python
def calculate_coordinator_effective_stake(
    self_stake: int,
    delegated_stake: int,
    max_effective_stake: int
) -> int:
    """
    Calculate effective stake for a coordinator.

    Returns: min(max_effective_stake, delegated_stake + min(self_stake, delegated_stake))
    """
    matched_stake = delegated_stake + min(self_stake, delegated_stake)
    return min(matched_stake, max_effective_stake)
```

**Rust Reference:**
```rust
// Location: programs/coordinator-pool/src/state/coordinator_pool.rs:1566
pub fn calculate_coordinator_effective_stake(
    self_stake: u64,
    delegated_stake: u64,
    max_effective_stake: u64,
) -> u64 {
    let matched_stake = delegated_stake.saturating_add(self_stake.min(delegated_stake));
    matched_stake.min(max_effective_stake)
}
```

**Examples:**

| Self Stake | Delegated Stake | Max Cap | Effective Stake | Explanation |
|------------|-----------------|---------|-----------------|-------------|
| 100k | 50k | 1M | 100k | DS + min(SS, DS) = 50k + 50k = 100k |
| 50k | 100k | 1M | 100k | DS + min(SS, DS) = 100k + 50k = 150k → capped at 100k |
| 200k | 300k | 250k | 250k | DS + min(SS, DS) = 300k + 200k = 500k → capped at 250k |
| 500k | 500k | 1M | 1M | DS + min(SS, DS) = 500k + 500k = 1M |
| 600k | 400k | 1M | 800k | DS + min(SS, DS) = 400k + 400k = 800k |

---

### 1.2 Total Effective Stake (TES)

Sum of all coordinator effective stakes in the protocol.

**Formula:**
```
TES = ∑(i=0 to N) CES_i

Where:
  N = total number of coordinators
  CES_i = Coordinator Effective Stake for coordinator i
```

**Python Implementation:**
```python
def calculate_total_effective_stake(
    coordinators: List[Coordinator],
    max_effective_stake: int
) -> int:
    """Sum effective stakes across all coordinators."""
    total = 0
    for coord in coordinators:
        effective = calculate_coordinator_effective_stake(
            coord.self_stake,
            coord.delegated_stake,
            max_effective_stake
        )
        total += effective
    return total
```

---

### 1.3 Total Boosted Stake (TBS) - For Season Selection

Used to rank coordinators for Season participation.

**Formula:**
```
TBS = SS + ∑(i=0 to N) DS_i × (1 + (TR × NPS_i))

Where:
  SS     = Self Stake
  DS_i   = Delegator i's stake
  TR     = Top Boost Rate (e.g., 0.25 for 25%)
  NPS_i  = Normalized Points Score for delegator i (0.0 to 1.0)
```

**Python Implementation:**
```python
def calculate_total_boosted_stake(
    self_stake: int,
    delegators: List[Tuple[int, float]],  # [(stake, points_score), ...]
    top_boost_rate: float = 0.25
) -> int:
    """
    Calculate total boosted stake including points multiplier.

    Args:
        self_stake: Coordinator's self stake
        delegators: List of (delegator_stake, normalized_points_score)
        top_boost_rate: Boost multiplier for top delegators (default 25%)
    """
    boosted_total = self_stake

    for delegator_stake, points_score in delegators:
        boost = 1.0 + (top_boost_rate * points_score)
        boosted_total += int(delegator_stake * boost)

    return boosted_total
```

---

## 2. Emission Distribution

### 2.1 Total Epoch Emission

**Formula:**
```
Total_Epoch_Emission = Base_Emission + Season_Emission

Where:
  Base_Emission   = Weekly base emission (protocol parameter)
  Season_Emission = Additional emission for coordinators in active season
```

**Python Implementation:**
```python
def calculate_total_epoch_emission(
    base_emission: int,
    season: Optional[Season],
    current_epoch: int,
    coordinator_in_season: bool
) -> int:
    """Calculate total emission for this epoch."""
    total = base_emission

    if season and season.is_active(current_epoch) and coordinator_in_season:
        total += season.epoch_emission

    return total
```

---

### 2.2 Coordinator Emission Share (Multi-Step Process)

**⚠️ IMPORTANT:** Emission distribution is NOT simply proportional to effective stake. It's a multi-step process that accounts for self vs delegated stake ratios and emission configuration percentages.

#### Step 1: Calculate Base Share Proportional to Effective Stake

**Formula:**
```
Coordinator_Base_Share = Total_Epoch_Emission × (CES / TES)

Where:
  CES = Coordinator Effective Stake
  TES = Total Effective Stake (all coordinators)
```

**Python Implementation:**
```python
def calculate_coordinator_base_share(
    total_epoch_emission: int,
    coordinator_effective_stake: int,
    total_effective_stake: int
) -> int:
    """Calculate base emission share for a coordinator."""
    if total_effective_stake == 0:
        return 0

    # Use integer arithmetic to match Rust precision
    return (total_epoch_emission * coordinator_effective_stake) // total_effective_stake
```

#### Step 2: Split Between Coordinator and Delegators

The base share is then split based on the ratio of self stake to delegated stake.

**Formula:**
```
Total_Stake = Self_Stake + Delegated_Stake

Coordinator_Emission_Raw = Coordinator_Base_Share × (Self_Stake / Total_Stake)
Delegator_Emission_Raw   = Coordinator_Base_Share × (Delegated_Stake / Total_Stake)
```

**Python Implementation:**
```python
def split_coordinator_delegator_emission(
    coordinator_base_share: int,
    self_stake: int,
    delegated_stake: int
) -> Tuple[int, int]:
    """
    Split base share between coordinator and delegators.

    Returns: (coordinator_emission_raw, delegator_emission_raw)
    """
    total_stake = self_stake + delegated_stake

    if total_stake == 0:
        return (0, 0)

    coordinator_raw = (coordinator_base_share * self_stake) // total_stake
    delegator_raw = (coordinator_base_share * delegated_stake) // total_stake

    return (coordinator_raw, delegator_raw)
```

#### Step 3: Apply Emission Configuration Percentages

Each raw emission is then split into three fund types based on coordinator configuration.

**Formula:**
```
# From total emission
Crunch_Fund_Inflow = (Coordinator_Emission_Raw + Delegator_Emission_Raw) × (crunch_fund_pct / 100)

# From coordinator emission
Coordinator_Fund_Inflow = Coordinator_Emission_Raw × (coordinator_pct / 100)

# From delegator emission
Delegator_Fund_Inflow = Delegator_Emission_Raw × (staker_pct / 100)

Where:
  crunch_fund_pct  = Coordinator config (e.g., 10%)
  coordinator_pct  = Coordinator config (e.g., 40%)
  staker_pct      = Coordinator config (e.g., 50%)
```

**Why Emissions Aren't Simply Proportional:**

Due to this multi-step process, a coordinator's final emission distribution can deviate significantly from their effective stake proportion. For example:

| Coordinator | Effective Stake % | Expected (Simple) | Actual Emission | Difference |
|-------------|-------------------|-------------------|-----------------|------------|
| Coord 0 | 41.9% | 132,086 | 169,841 | +28.6% |
| Coord 1 | 37.1% | 116,990 | 91,270 | -22.0% |
| Coord 2 | 23.2% | 73,149 | 54,286 | -25.8% |

These differences arise from varying self_stake/delegated_stake ratios and emission config percentages across coordinators.

**Complete Python Implementation:**
```python
def calculate_coordinator_emission_complete(
    total_epoch_emission: int,
    coordinator_effective_stake: int,
    total_effective_stake: int,
    self_stake: int,
    delegated_stake: int,
    emission_config: EmissionConfig
) -> Dict[str, int]:
    """
    Complete multi-step emission calculation.

    Returns: Dictionary with fund inflows:
        - 'crunch_fund': Amount to crunch fund
        - 'coordinator_fund': Amount to coordinator fund
        - 'delegator_fund': Amount to delegator fund
        - 'total_coordinator_emission': Total for this coordinator
    """
    # Step 1: Calculate base share proportional to effective stake
    if total_effective_stake == 0:
        return {
            'crunch_fund': 0,
            'coordinator_fund': 0,
            'delegator_fund': 0,
            'total_coordinator_emission': 0
        }

    base_share = (total_epoch_emission * coordinator_effective_stake) // total_effective_stake

    # Step 2: Split between coordinator and delegators
    total_stake = self_stake + delegated_stake
    if total_stake == 0:
        return {
            'crunch_fund': 0,
            'coordinator_fund': 0,
            'delegator_fund': 0,
            'total_coordinator_emission': 0
        }

    coordinator_raw = (base_share * self_stake) // total_stake
    delegator_raw = (base_share * delegated_stake) // total_stake

    # Step 3: Apply emission config percentages
    total_emission = coordinator_raw + delegator_raw

    crunch_fund = (total_emission * emission_config.crunch_fund_pct) // 100
    coordinator_fund = (coordinator_raw * emission_config.coordinator_pct) // 100
    delegator_fund = (delegator_raw * emission_config.staker_pct) // 100

    return {
        'crunch_fund': crunch_fund,
        'coordinator_fund': coordinator_fund,
        'delegator_fund': delegator_fund,
        'total_coordinator_emission': total_emission
    }
```

**Rust Note:**
Uses fixed-point arithmetic with FRAC_64 = 1_000_000_000 (9 decimal places)

---

### 2.3 Fund Distribution with Lock Percentages

Emissions are split into three funds based on coordinator configuration.

**Formula:**
```
Crunch_Fund_Inflow      = Total_Emission × (crunch_fund_pct / 100)
Coordinator_Fund_Inflow = Coordinator_Emission × (coordinator_pct / 100)
Delegator_Fund_Inflow   = Delegator_Emission × (staker_pct / 100)

Where:
  Total_Emission       = Coordinator_Emission + Delegator_Emission
  crunch_fund_pct      = Coordinator config (e.g., 10%)
  coordinator_pct      = Coordinator config (e.g., 40%)
  staker_pct          = Coordinator config (e.g., 50%)
```

**Lock Percentages:**
- **Coordinator Fund:** 90% locked, 10% immediately available
- **Delegator Fund:** 50% locked, 50% immediately available
- **Crunch Fund:** 100% locked (only released via emission checkpoints)

**Python Implementation:**
```python
def distribute_emissions_to_funds(
    coordinator_emission: int,
    delegator_emission: int,
    config: EmissionConfig
) -> FundInflows:
    """
    Distribute emissions to three fund types.

    Returns: FundInflows with amounts for each fund
    """
    total_emission = coordinator_emission + delegator_emission

    # Calculate inflows (percentages are 0-100)
    crunch_inflow = (total_emission * config.crunch_fund_pct) // 100
    coordinator_inflow = (coordinator_emission * config.coordinator_pct) // 100
    delegator_inflow = (delegator_emission * config.staker_pct) // 100

    return FundInflows(
        crunch=crunch_inflow,
        coordinator=coordinator_inflow,
        delegator=delegator_inflow
    )
```

**Constraints (Protocol-Level):**
```python
# Emission percentage ranges
COORDINATOR_EMISSION_MIN = 0   # Allow 0% for community coordinators
COORDINATOR_EMISSION_MAX = 40  # Prevent coordinator taking too much

CRUNCH_EMISSION_MIN = 20       # Force minimum to crunchers
CRUNCH_EMISSION_MAX = 100      # Allow 100% to crunches

DELEGATOR_EMISSION_MIN = 20    # Force minimum to delegators
DELEGATOR_EMISSION_MAX = 40    # Cap delegator percentage

# Lock percentages
COORDINATOR_LOCK_PCT = 90      # 90% locked
DELEGATOR_LOCK_PCT = 50        # 50% locked
CRUNCH_LOCK_PCT = 100          # 100% locked
```

---

## 3. Emission Checkpoints (Drain Logic)

### 3.1 Individual Delegator Share from Drain

When an emission checkpoint is processed, locked funds are drained and distributed.

**Drain Rate:** The protocol drains **10% of fund balances per epoch** when a checkpoint is created.
- Defined by `EPOCH_DRAIN_RATE` constant in `programs/coordinator-pool/src/constants.rs`
- Value: `FRAC_64 / 10 = 100_000_000` (10% in FRAC_64 format)
- Applies to all three fund types: Coordinator Fund, Delegator Fund, and Crunch Fund

**Formula (from tokenomics doc):**
```javascript
// drain_ratio is currently 0.10 (10%)
your_unlocked_share = 0.10 × delegator_fund_balance
                      × (your_active_stake / total_active_delegated_stake)
```

**Expanded:**
```
Individual_Share = Drain_Amount × (Individual_Active_Stake / Total_Active_Stake)

Where:
  Drain_Amount         = delegator_fund_balance × 0.10  (10% drain rate)
  Individual_Active_Stake = Your current stake at checkpoint time
  Total_Active_Stake      = Sum of all active stakes at checkpoint time
```

**Example:**
- Delegator fund balance: 1,000,000 CRNCH
- Your active stake: 500,000 CRNCH (50% of total)
- Drain amount: 1,000,000 × 0.10 = 100,000 CRNCH
- Your share: 100,000 × 0.50 = 50,000 CRNCH

**Key Property:** Uses **current active stake**, not historical stake.

**Python Implementation:**
```python
# Drain rate constant (matches Rust EPOCH_DRAIN_RATE)
EPOCH_DRAIN_RATE = 0.10  # 10% per epoch

def calculate_delegator_checkpoint_share(
    delegator_fund_balance: int,
    individual_active_stake: int,
    total_active_delegated_stake: int,
    drain_ratio: float = EPOCH_DRAIN_RATE  # Default to 10%
) -> int:
    """
    Calculate individual delegator's share from checkpoint drain.

    Uses only current active stake - rewards present contribution.

    Args:
        delegator_fund_balance: Current balance in delegator fund
        individual_active_stake: Your current active stake
        total_active_delegated_stake: Total active stake across all delegators
        drain_ratio: Percentage drained per epoch (default: 0.10 = 10%)

    Returns:
        Your share of the drained amount in CRNCH
    """
    if total_active_delegated_stake == 0:
        return 0

    drain_amount = int(delegator_fund_balance * drain_ratio)

    individual_share = (drain_amount * individual_active_stake) // total_active_delegated_stake

    return individual_share
```

---

### 3.2 Multiple Checkpoints in Same Epoch

If multiple emission checkpoints occur in the same epoch, values are averaged.

**Formula:**
```
Avg_Cruncher_Emission = (∑ Cruncher_Emissions) / N
Avg_Data_Emission     = (∑ Data_Emissions) / N
Avg_Compute_Emission  = (∑ Compute_Emissions) / N

Where:
  N = Number of checkpoints in this epoch
```

**Note:** Coordinator and Delegator distributions are **not affected** by averaging - they're based on stake at epoch advance time.

---

## 4. APR Calculations

### 4.1 Weekly Return Rate

**Formula:**
```
Weekly_Return_Rate = Emission / Stake
```

**Python Implementation:**
```python
def calculate_weekly_return_rate(emission: int, stake: int) -> float:
    """Calculate weekly return as a decimal."""
    if stake == 0:
        return 0.0
    return emission / stake
```

---

### 4.2 Annual Percentage Rate (APR)

Annualize weekly return and convert to percentage.

**Formula:**
```
APR = (Emission / Stake) × 52 × 100

Where:
  52 = weeks per year
  100 = convert to percentage
```

**Python Implementation:**
```python
def calculate_apr(emission: int, stake: int) -> float:
    """
    Calculate APR as percentage.

    Returns: Annual percentage rate (e.g., 5200.0 for 5,200%)
    """
    if stake == 0:
        return 0.0

    weekly_rate = emission / stake
    annual_rate = weekly_rate * 52  # Annualize
    apr_pct = annual_rate * 100     # Convert to percentage

    return apr_pct
```

**⚠️ Common Bug:**
Do NOT divide by FRAC_64 again! The emission and stake are already in normal units.

**Incorrect (causes APR to be 0.0000003%):**
```python
# WRONG!
apr = (emission / stake) * 52 * 100 / FRAC_64  # ❌
```

**Correct:**
```python
# RIGHT!
apr = (emission / stake) * 52 * 100  # ✓
```

---

### 4.3 Coordinator APR

**Formula:**
```
Coordinator_APR = (Coordinator_Emission / Self_Stake) × 52 × 100
```

**Python Implementation:**
```python
def calculate_coordinator_apr(
    coordinator_emission: int,
    self_stake: int
) -> float:
    """Calculate coordinator APR."""
    return calculate_apr(coordinator_emission, self_stake)
```

---

### 4.4 Delegator APR

**Formula:**
```
Delegator_APR = (Delegator_Emission / Delegated_Stake) × 52 × 100
```

**Python Implementation:**
```python
def calculate_delegator_apr(
    delegator_emission: int,
    delegated_stake: int
) -> float:
    """Calculate delegator APR."""
    return calculate_apr(delegator_emission, delegated_stake)
```

---

## 5. Fund Balance Reconciliation

### 5.1 Fund Balance Change with Lock Percentages

**⚠️ IMPORTANT:** Not all emission inflows are added to fund balances! Each fund type has different lock percentages that determine how much is added to the balance vs distributed immediately.

#### Lock Percentages by Fund Type

```
Coordinator Fund: 90% locked → added to balance
                 10% unlocked → distributed immediately

Delegator Fund:   50% locked → added to balance
                 50% unlocked → distributed immediately

Crunch Fund:     100% locked → added to balance
                   0% unlocked → all held until checkpoint drains
```

#### Complete Fund Balance Formula

**Formula:**
```
Fund_Balance(epoch_N) = Fund_Balance(epoch_N-1) + Locked_Inflows - Outflows

Where:
  Locked_Inflows = Emissions × Lock_Percentage

  # For each fund type:
  Crunch_Locked_Inflow      = Crunch_Emission × 1.00      (100% locked)
  Coordinator_Locked_Inflow = Coordinator_Emission × 0.90 (90% locked)
  Delegator_Locked_Inflow   = Delegator_Emission × 0.50  (50% locked)

  Outflows = Checkpoint_Drains + Expired_Funds
```

**Why This Matters:**

If a coordinator receives 10M total emissions in a lifetime and has 5M in drains, the simple calculation would expect:
```
Expected: 10M - 5M = 5M balance
```

But the actual balance will be much lower because only a portion is locked:
```
Actual (example):
  Crunch fund:      1M × 100% = 1.0M locked
  Coordinator fund: 6M × 90%  = 5.4M locked
  Delegator fund:   3M × 50%  = 1.5M locked
  Total locked: 7.9M
  After drains (5M): 2.9M balance
```

**Python Implementation:**
```python
# Lock percentage constants
COORDINATOR_LOCK_PCT = 0.90  # 90%
DELEGATOR_LOCK_PCT = 0.50    # 50%
CRUNCH_LOCK_PCT = 1.00       # 100%

def update_fund_balance_with_locks(
    current_balance: int,
    emission_inflow: int,
    lock_percentage: float,
    checkpoint_drain: int,
    expired_amount: int
) -> int:
    """
    Update fund balance accounting for lock percentage.

    Args:
        current_balance: Current fund balance
        emission_inflow: Total emission to this fund
        lock_percentage: Percentage locked (0.0 to 1.0)
        checkpoint_drain: Amount drained via checkpoints
        expired_amount: Amount expired (> 52 weeks old)
    """
    # Only locked portion is added to balance
    locked_inflow = int(emission_inflow * lock_percentage)

    new_balance = current_balance + locked_inflow - checkpoint_drain - expired_amount

    # Sanity check
    assert new_balance >= 0, f"Fund balance cannot be negative (got {new_balance})"

    return new_balance

def update_all_fund_balances(
    crunch_balance: int,
    coordinator_balance: int,
    delegator_balance: int,
    crunch_emission: int,
    coordinator_emission: int,
    delegator_emission: int,
    checkpoint_drains: Dict[str, int],
    expired_amounts: Dict[str, int]
) -> Tuple[int, int, int]:
    """
    Update all three fund balances with correct lock percentages.

    Returns: (new_crunch_balance, new_coordinator_balance, new_delegator_balance)
    """
    new_crunch = update_fund_balance_with_locks(
        crunch_balance,
        crunch_emission,
        CRUNCH_LOCK_PCT,
        checkpoint_drains.get('crunch', 0),
        expired_amounts.get('crunch', 0)
    )

    new_coordinator = update_fund_balance_with_locks(
        coordinator_balance,
        coordinator_emission,
        COORDINATOR_LOCK_PCT,
        checkpoint_drains.get('coordinator', 0),
        expired_amounts.get('coordinator', 0)
    )

    new_delegator = update_fund_balance_with_locks(
        delegator_balance,
        delegator_emission,
        DELEGATOR_LOCK_PCT,
        checkpoint_drains.get('delegator', 0),
        expired_amounts.get('delegator', 0)
    )

    return (new_crunch, new_coordinator, new_delegator)
```

**Example:**
```python
# Coordinator receives 1M emission
coordinator_emission = 1_000_000

# Only 90% is added to fund balance
locked_amount = 1_000_000 * 0.90 = 900_000
unlocked_amount = 1_000_000 * 0.10 = 100_000  # Distributed immediately

# Fund balance increases by locked amount only
fund_balance += 900_000  # NOT 1,000,000!
```

---

### 5.2 Fund Expiry (52 Weeks)

Funds expire after 52 weeks to prevent passive accumulation.

**Formula:**
```
If (current_epoch - emission_epoch) > 52:
    expired_amount = emissions_from_that_epoch
    fund_balance -= expired_amount
```

**Python Implementation:**
```python
def calculate_expired_funds(
    fund_history: List[Tuple[int, int]],  # [(epoch, amount), ...]
    current_epoch: int,
    expiry_weeks: int = 52
) -> int:
    """
    Calculate total expired funds.

    Args:
        fund_history: List of (epoch, emission_amount) tuples
        current_epoch: Current epoch number
        expiry_weeks: Number of weeks before expiry (default 52)
    """
    expired_total = 0

    for emission_epoch, amount in fund_history:
        weeks_old = current_epoch - emission_epoch
        if weeks_old > expiry_weeks:
            expired_total += amount

    return expired_total
```

---

## 6. Points Emission Boost

### 6.1 Points-Based Emission Multiplier

**Formula:**
```
Total_Emission_With_Boost = Base_Emission × (1 + (TR × NPS))

Where:
  TR  = Top Boost Rate (e.g., 0.25 for 25% boost)
  NPS = Normalized Points Score (0.0 to 1.0)
```

**Python Implementation:**
```python
def apply_points_boost(
    base_emission: int,
    normalized_points_score: float,
    top_boost_rate: float = 0.25
) -> int:
    """
    Apply points-based boost to emissions.

    Args:
        base_emission: Base emission amount
        normalized_points_score: Score from 0.0 to 1.0
        top_boost_rate: Maximum boost percentage (default 25%)
    """
    boost_multiplier = 1.0 + (top_boost_rate * normalized_points_score)
    return int(base_emission * boost_multiplier)
```

---

## 7. Protocol Constants

### 7.1 Fixed-Point Arithmetic

**FRAC_64:**
```python
FRAC_64 = 1_000_000_000  # 9 decimal places
```

Used in Rust for fixed-point arithmetic. Python simulation must match.

**Converting Percentage to FRAC_64:**
```python
def pct_to_frac64(percentage: float) -> int:
    """Convert percentage (0-100) to FRAC_64 basis."""
    return int((percentage / 100.0) * FRAC_64)

# Example: 40% -> 400_000_000
```

**Converting FRAC_64 to Percentage:**
```python
def frac64_to_pct(frac64_value: int) -> float:
    """Convert FRAC_64 value to percentage."""
    return (frac64_value / FRAC_64) * 100.0

# Example: 400_000_000 -> 40.0%
```

---

### 7.2 Time Constants

```python
WEEKS_PER_YEAR = 52
FUND_EXPIRY_WEEKS = 52
EPOCHS_PER_WEEK = 1  # Configurable in scenarios
```

---

## 8. Verification Formulas

### 8.1 Balance Composition Check

**Invariant:**
```
total_balance = crunch_balance + coordinator_balance + delegator_balance
```

**Python Check:**
```python
def verify_balance_composition(
    total_balance: int,
    crunch_balance: int,
    coordinator_balance: int,
    delegator_balance: int,
    tolerance: float = 1.0
) -> bool:
    """Verify fund sub-balances sum to total."""
    calculated_total = crunch_balance + coordinator_balance + delegator_balance
    diff = abs(total_balance - calculated_total)
    return diff < tolerance
```

---

### 8.2 Emission Conservation

**Invariant:**
```
∑(all_coordinator_emissions) ≤ base_emission + season_emission
```

**Python Check:**
```python
def verify_emission_conservation(
    coordinator_emissions: List[int],
    base_emission: int,
    season_emission: int,
    tolerance: float = 100.0
) -> bool:
    """Verify total emissions don't exceed available."""
    total_distributed = sum(coordinator_emissions)
    total_available = base_emission + season_emission
    return total_distributed <= total_available + tolerance
```

---

### 8.3 Emission Proportionality

**Invariant:**
```
(coordinator_emission / total_emission) ≈ (effective_stake / total_effective_stake)
```

**Python Check:**
```python
def verify_emission_proportionality(
    coordinator_emission: int,
    total_emission: int,
    effective_stake: int,
    total_effective_stake: int,
    tolerance_pct: float = 1.0
) -> bool:
    """Verify emissions are proportional to effective stake."""
    if total_emission == 0 or total_effective_stake == 0:
        return coordinator_emission == 0

    emission_ratio = coordinator_emission / total_emission
    stake_ratio = effective_stake / total_effective_stake

    diff_pct = abs(emission_ratio - stake_ratio) * 100
    return diff_pct < tolerance_pct
```

---

## 9. Quick Reference

### Key Formulas Summary

| Calculation | Formula | Python Function |
|-------------|---------|-----------------|
| Effective Stake | `min(max_cap, DS + min(SS, DS))` | `calculate_coordinator_effective_stake()` |
| Coordinator Share | Multi-step (see Section 2.2) | `calculate_coordinator_emission_complete()` |
| APR | `(Emission / Stake) × 52 × 100` | `calculate_apr()` |
| Drain Share | `Drain × (Your_Stake / Total_Stake)` | `calculate_delegator_checkpoint_share()` |
| Fund Balance | `Previous + (Inflows × Lock%) - Outflows` | `update_fund_balance_with_locks()` |

---

## 10. Common Pitfalls

### ❌ Don't Do This

1. **Double FRAC_64 Division in APR:**
   ```python
   # WRONG!
   apr = (emission / stake) * 52 * 100 / FRAC_64
   ```

2. **Using Total Stake Instead of Effective Stake:**
   ```python
   # WRONG!
   share = total_emission * (total_stake / all_total_stake)
   ```

3. **Ignoring Effective Stake Cap:**
   ```python
   # WRONG!
   effective_stake = self_stake + delegated_stake  # Missing cap!
   ```

4. **Using Historical Stake for Checkpoints:**
   ```python
   # WRONG! Must use current active stake
   share = drain * (historical_stake / total_historical)
   ```

5. **Assuming Emissions Are Simply Proportional to Effective Stake:**
   ```python
   # WRONG! Too simplistic
   expected_emission = total_emission * (effective_stake / total_effective_stake)
   # This ignores self/delegated stake split and emission config percentages
   ```

6. **Ignoring Lock Percentages in Fund Reconciliation:**
   ```python
   # WRONG! Not all emissions are added to balances
   fund_balance = previous_balance + total_emissions - drains
   # Should be: previous_balance + (emissions × lock_pct) - drains
   ```

7. **Using Simple Proportionality for Emission Verification:**
   ```python
   # WRONG! Will show 20-30% "errors" that are actually expected
   if abs(emission - expected_proportional) > tolerance:
       raise Error("Emission mismatch")
   # Emissions are NOT simply proportional - see Section 2.2
   ```

### ✓ Do This

1. **APR Calculation:**
   ```python
   apr = (emission / stake) * 52 * 100  # ✓
   ```

2. **Use Effective Stake:**
   ```python
   effective = calculate_coordinator_effective_stake(...)  # ✓
   share = total_emission * (effective / total_effective)
   ```

3. **Current Stake for Checkpoints:**
   ```python
   share = drain * (current_active_stake / total_active)  # ✓
   ```

4. **Multi-Step Emission Calculation:**
   ```python
   # ✓ Complete calculation
   result = calculate_coordinator_emission_complete(
       total_epoch_emission,
       coordinator_effective_stake,
       total_effective_stake,
       self_stake,
       delegated_stake,
       emission_config
   )
   ```

5. **Fund Balance with Lock Percentages:**
   ```python
   # ✓ Account for lock percentages
   locked_inflow = emission * lock_percentage
   new_balance = current_balance + locked_inflow - drains - expired
   ```

---

**Last Updated:** December 20, 2025
**Version:** 1.0
**Based on:** Crunch Tokenomics Design Document
