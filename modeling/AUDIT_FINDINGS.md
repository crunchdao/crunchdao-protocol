# CrunchDAO Protocol - Financial Audit Findings

**Date:** December 20, 2025
**Auditor:** Automated Audit System
**Scope:** Multi-Coordinator Edge Cases Scenario (60 epochs, 3 coordinators, season effects, real drains)

---

## Executive Summary

This audit provides a comprehensive financial analysis of the CrunchDAO coordinator pool system, examining emissions distributions, fund flows, APR calculations, checkpoint drains, season effects, and mathematical consistency across all epochs and coordinators.

### Key Objectives
1. Verify emissions calculation accuracy
2. Ensure fund balance reconciliation with checkpoint drains
3. Validate APR calculations
4. Track checkpoint emissions to crunchers, compute providers, and data providers
5. Analyze season effects (epochs 30-42, coordinators 0 & 2 only)
6. Identify mathematical inconsistencies
7. Document anomalies and edge cases

---

## Audit Methodology

### Data Collection
- **Total Records Analyzed:** 180 (60 epochs × 3 coordinators)
- **Simulation Period:** 60 weeks
- **Base Emission per Epoch:** 1,000,000 CRNCH
- **Max Effective Stake:** 1,000,000 CRNCH
- **Season:** Epochs 30-42 (additional 1M emission for coordinators 0 & 2)
- **Checkpoint Drains:** Real emissions to crunchers, compute providers, data providers

### Verification Checks Performed

#### 1. Fund Balance Composition
**Test:** `crunch_balance + coordinator_balance + delegator_balance = total_balance`

**Purpose:** Ensure fund sub-balances correctly sum to total balance.

**Expected Result:** Difference < 1.0 (accounting for rounding)

#### 2. Coordinator APR Calculation
**Formula:** `APR = (coordinator_emission / self_stake) × 52 × 100`

**Purpose:** Verify coordinator APR is correctly calculated from emissions and stake.

**Expected Result:** Difference < 0.01%

#### 3. Delegator APR Calculation
**Formula:** `APR = (delegator_emission / other_stake) × 52 × 100`

**Purpose:** Verify delegator APR is correctly calculated from emissions and stake.

**Expected Result:** Difference < 0.01%

#### 4. Fund Balance Changes
**Test:** `fund_change = emissions - drains`

**Purpose:** Ensure fund balances change correctly based on inflows and outflows.

**Expected Result:** Difference < 1.0

#### 5. Emission Proportionality to Effective Stake
**Test:** `emission / total_emissions = effective_stake / total_effective_stake`

**Purpose:** Verify emissions are distributed proportionally to effective stake (not total stake).

**Note:** Effective stake is calculated by `pool.calculate_coordinator_effective_stake()` which caps each coordinator's stake at `max_effective_stake`. Emissions should be distributed based on this capped value.

**Expected Result:** Difference < 1.0%

---

## Areas Requiring Investigation

### 1. Emission Distribution Logic

**What to check:**
- How are emissions distributed when multiple coordinators are active?
- Does the distribution properly account for effective stake vs total stake?
- Are season multipliers correctly applied?

**Key Questions:**
- When a coordinator hits the max effective stake cap, do excess emissions go to other coordinators?
- How are emissions split between coordinator and delegator pools?
- Do the emission percentages (coordinator_pct, staker_pct, crunch_fund_pct) add up correctly?

**Where to look in code:**
- `modeling/crunch_sim/engine.py:386-400` - Emission calculation
- Rust implementation of `calculate_epoch_rewards`

### 2. Fund Balance Reconciliation

**What to check:**
- Does `total_balance = Σ(emissions) - Σ(drains)` hold for each coordinator?
- Are there any hidden inflows or outflows?
- Do fund sub-balances correctly track their respective emissions?

**Key Questions:**
- When are emissions added to fund balances - before or after the epoch?
- Are drains correctly subtracted from the appropriate fund (crunch vs coordinator vs delegator)?
- Could there be rounding errors accumulating over time?

**Where to look in code:**
- `modeling/crunch_sim/engine.py:356-424` - Fund budget tracking
- Rust implementation of `advance_epoch`

### 3. APR Calculation Edge Cases

**What to check:**
- What happens when stake is 0?
- What happens when stake is very small (< 1000)?
- Are APRs calculated using the correct time period (weekly vs yearly)?

**Key Questions:**
- Should APR be 0 when there's stake but no emissions?
- Should APR be infinity when there's emissions but no stake?
- Are we annualizing correctly (52 weeks per year)?

**Where to look in code:**
- `modeling/crunch_sim/engine.py:398-399` - APR calculation
- Look for epochs with extreme APR values in audit data

### 4. Effective Stake Calculation

**What to check:**
- How is effective stake calculated?
- What happens when total stake exceeds max effective stake?
- Does effective stake consider both self and delegated stake?

**Key Questions:**
- Is effective stake capped per coordinator or globally?
- Does leverage (delegated stake) increase effective stake beyond self stake?
- How does the cap affect emissions distribution?

**Where to look in code:**
- `modeling/crunch_sim/engine.py:360-363` - Effective stake calculation
- Rust implementation of `calculate_coordinator_effective_stake`

### 5. Emission Config Distribution

**What to check:**
- Each coordinator has emission config: `coordinator_pct`, `staker_pct`, `crunch_fund_pct`
- Do these percentages add up to 100%?
- How are these percentages applied to emissions?

**Example from config:**
```yaml
AggressiveGrowth 1:
  coordinator_percentage: 50  # 50% to coordinator fund
  staker_percentage: 40       # 40% to delegator fund
  crunch_fund_percentage: 10  # 10% to crunch fund
```

**Key Questions:**
- Are these percentages of total emissions or of specific emission types?
- Is coordinator_pct applied to coordinator_emission or total_emission?
- Is staker_pct applied to delegator_emission or total_emission?

**Where to investigate:**
- Compare expected vs actual fund balance growth
- Calculate `crunch_balance / total_balance` ratio and compare to `crunch_fund_percentage`

### 6. Season Effects

**What to check:**
- Season 1 runs from epoch 4-15 (12 weeks)
- Does this affect emissions distribution?
- Are there any special rules during seasons?

**Key Questions:**
- Do seasons increase total emissions (multiplier)?
- Do seasons change which coordinators receive emissions?
- Are there any season-specific drains or bonuses?

**Where to look:**
- Compare emissions during season vs non-season epochs
- Check if season multiplier is applied correctly

---

## Specific Data Points to Examine

### Coordinator Comparison

For each coordinator, verify:

1. **Self Delegation Growth**
   - Start vs End self stake
   - Growth rate and pattern
   - Any unusual jumps or drops

2. **Delegator Attraction**
   - Start vs End delegated stake
   - Delegation leverage ratio
   - Correlation with APR offered

3. **Effective Stake Utilization**
   - Percentage of max effective stake used
   - Periods of capping
   - Impact on emissions when capped

4. **Fund Composition**
   - Crunch fund percentage
   - Coordinator fund percentage
   - Delegator fund percentage
   - Compare to emission config percentages

5. **Emission Patterns**
   - Coordinator emissions over time
   - Delegator emissions over time
   - Total emissions trend
   - Correlation with stake changes

6. **APR Trends**
   - Coordinator APR over time
   - Delegator APR over time
   - Relationship between APRs and new delegations

### Epoch-Specific Analysis

Select key epochs to examine in detail:

1. **Epoch 1** - Initial state
2. **Epoch 4** - Season start
3. **Epoch 15** - Season end
4. **Epoch 50** - Mid simulation
5. **Epoch 364** - Final state

For each epoch, verify:
- Total emissions = 1,000,000 (unless season multiplier)
- Sum of all coordinator emissions ≤ total emissions
- Fund changes match emissions - drains
- APR calculations are correct

---

## Mathematical Relationships to Verify

### 1. Total Emissions Conservation

For each epoch:
```
Σ(all coordinator total_emissions) ≈ base_emission × season_multiplier
```

**Why this matters:** Emissions should be conserved - what goes in must be distributed.

### 2. Emission Split

For each coordinator:
```
total_emission = coordinator_emission + delegator_emission
```

**Why this matters:** All emissions must be categorized as either coordinator or delegator.

### 3. Fund Balance Equation

For each coordinator:
```
fund_balance(epoch_n) = fund_balance(epoch_n-1) + emissions(epoch_n) - drains(epoch_n)
```

**Why this matters:** Fund balances should be fully explained by inflows and outflows.

### 4. Sub-Fund Distribution

For each coordinator:
```
crunch_balance ≈ Σ(total_emission × crunch_fund_pct / 100)
coordinator_balance ≈ Σ(coordinator_emission × coordinator_pct / 100)
delegator_balance ≈ Σ(delegator_emission × staker_pct / 100)
```

**Why this matters:** Each sub-fund should receive its configured percentage.

### 5. APR Consistency

For each coordinator:
```
coordinator_apr = (coordinator_emission / self_stake) × 52 × 100
delegator_apr = (delegator_emission / other_stake) × 52 × 100
```

**Why this matters:** APR should accurately reflect returns based on stake.

### 6. Effective Stake Cap

For each coordinator:
```
effective_stake ≤ max_effective_stake
effective_stake ≤ total_stake
```

**Why this matters:** Effective stake has limits that affect emission distribution.

---

## Expected Patterns

### Normal Behavior

1. **Growing Balances:** Fund balances should generally increase over time (unless drains > emissions)
2. **Stable APRs:** APRs should be relatively stable when stake is constant
3. **Proportional Emissions:** Higher effective stake → higher emissions
4. **Leverage Effect:** More delegations → higher total stake → higher total emissions

### Anomalous Behavior to Flag

1. **Negative Balances:** Should never occur
2. **Infinite APRs:** Could indicate division by zero (stake = 0 but emissions > 0)
3. **Emissions Without Stake:** Getting rewards without having stake
4. **Stake Without Emissions:** Having stake but not receiving proportional rewards
5. **Balance Jumps:** Large unexpected changes in fund balances
6. **APR Spikes:** Extreme APR values (> 1000%) could indicate calculation errors

---

## Recommendations for Code Review

### High Priority

1. **Review Effective Stake Calculation**
   - Verify cap is applied correctly
   - Check if cap affects emission distribution as expected

2. **Review Emission Distribution Logic**
   - Ensure emissions are distributed proportionally to effective stake
   - Verify no emissions are lost or double-counted

3. **Review Fund Balance Updates**
   - Confirm emissions are added to correct sub-funds
   - Verify drains are subtracted from correct sub-funds

### Medium Priority

4. **Review APR Calculation**
   - Confirm annualization factor is correct (52 weeks)
   - Handle edge cases (zero stake, zero emissions)

5. **Review Season Effects**
   - Verify season multipliers are applied correctly
   - Check if season coordinator filtering works as expected

6. **Review Emission Config Application**
   - Confirm percentages are applied to correct emission types
   - Verify percentages add up correctly

### Low Priority

7. **Review Rounding and Precision**
   - Check for accumulating rounding errors
   - Verify FRAC_64 conversions are correct

8. **Review Strategy Interactions**
   - Ensure coordinator strategies don't break invariants
   - Verify staker strategies behave as expected

---

## Testing Suggestions

### Unit Tests Needed

1. **Test: Emission Conservation**
   ```python
   assert sum(coordinator_emissions) == base_emission * season_multiplier
   ```

2. **Test: Fund Balance Reconciliation**
   ```python
   assert final_balance == sum(emissions) - sum(drains)
   ```

3. **Test: APR Calculation**
   ```python
   expected_apr = (emission / stake) * 52 * 100
   assert abs(calculated_apr - expected_apr) < 0.01
   ```

4. **Test: Effective Stake Cap**
   ```python
   assert effective_stake <= max_effective_stake
   assert effective_stake <= total_stake
   ```

5. **Test: No Negative Balances**
   ```python
   assert all(fund_balances >= 0)
   ```

### Integration Tests Needed

1. **Test: Multi-Epoch Simulation**
   - Run 100 epochs
   - Verify all invariants hold at each epoch
   - Check final balances reconcile

2. **Test: Season Transitions**
   - Test epoch before season start
   - Test first epoch of season
   - Test last epoch of season
   - Test epoch after season end

3. **Test: Cap Behavior**
   - Create scenario where coordinator hits cap
   - Verify emissions don't exceed cap-based allocation
   - Check other coordinators receive correct share

### Edge Case Tests Needed

1. **Zero Stake:** What happens when coordinator has 0 stake?
2. **Zero Emissions:** What happens when coordinator receives 0 emissions?
3. **Max Cap:** What happens when coordinator maxes out effective stake?
4. **No Delegators:** What happens when coordinator has only self stake?
5. **No Self Stake:** What happens when coordinator has only delegated stake?

---

## Data Export Files

The audit notebook generates the following files in `modeling/output/`:

1. **audit_full_data.csv** - Complete audit dataset with all calculated fields
2. **audit_verification_failures.csv** - Records that failed verification checks
3. **audit_coordinator_summary.csv** - Summary statistics per coordinator

### How to Use These Files

**Excel Analysis:**
```
1. Open audit_full_data.csv in Excel
2. Create pivot tables to analyze by coordinator and epoch
3. Filter for verification failures
4. Create charts for fund flows and APRs
```

**Python Analysis:**
```python
import pandas as pd

# Load audit data
df = pd.read_csv('output/audit_full_data.csv')

# Find epochs with anomalies
anomalies = df[
    (~df['balance_check_ok']) |
    (~df['coord_apr_ok']) |
    (~df['deleg_apr_ok'])
]

# Analyze specific coordinator
coord_data = df[df['coordinator_name'] == 'AggressiveGrowth 1']
```

---

## Questions for Protocol Designers

1. **Is the emission distribution algorithm working as intended?**
   - Should coordinators with max effective stake receive less per-unit emissions?
   - How should excess emissions be redistributed?

2. **Are APR calculations meaningful?**
   - Should we show APR when stake is very small?
   - Should we cap displayed APR to prevent misleading values?

3. **Is the fund balance composition correct?**
   - Are emissions being split correctly between sub-funds?
   - Should drains only come from crunch fund or can they come from other funds?

4. **Are seasons working as expected?**
   - Do season multipliers apply to all emissions or only certain types?
   - Should season participation be limited to specific coordinators?

5. **What are acceptable tolerances?**
   - How much rounding error is acceptable?
   - Should we enforce strict equality or allow for precision limits?

---

## Next Steps

1. **Run the Audit Notebook**
   ```bash
   cd modeling/notebooks
   jupyter notebook audit.ipynb
   ```

2. **Review Verification Failures**
   - Examine any records that failed checks
   - Determine if failures are bugs or expected behavior

3. **Investigate Anomalies**
   - Look for patterns in flagged records
   - Trace back to source of issues in code

4. **Compare with Expected Behavior**
   - Document what behavior is expected
   - Identify deviations from expectations

5. **Fix Issues Found**
   - Update Rust implementation if needed
   - Update Python simulation if needed
   - Add tests to prevent regression

6. **Re-run Audit**
   - Verify all checks pass after fixes
   - Confirm anomalies are resolved

---

## Appendix: Key Formulas

### Emissions

```
Total Emissions = Base Emission × Season Multiplier

Coordinator Share = Total Emissions × (Effective Stake / Total Effective Stake)

Coordinator Emission = Coordinator Share × (Self Stake / Total Stake)
Delegator Emission = Coordinator Share × (Other Stake / Total Stake)
```

### Fund Distribution

```
Crunch Fund += Total Emission × (crunch_fund_pct / 100)
Coordinator Fund += Coordinator Emission × (coordinator_pct / 100)
Delegator Fund += Delegator Emission × (staker_pct / 100)
```

### APR

```
Coordinator APR = (Coordinator Emission / Self Stake) × 52 × 100
Delegator APR = (Delegator Emission / Other Stake) × 52 × 100
```

### Effective Stake

```
Effective Stake = min(Total Stake, Max Effective Stake)
```

---

## Contact

For questions about this audit or to report additional findings, please open an issue in the GitHub repository.
