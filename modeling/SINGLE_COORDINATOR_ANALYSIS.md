# Single Coordinator Deep Dive Analysis

**Generated:** December 21, 2025
**Scenario:** `scenarios/single_coordinator_detailed.yaml`
**Script:** `scripts/run_single_coordinator_deep_dive.py`

## Overview

This analysis provides ultra-detailed visualizations of a single coordinator's complete tokenomics journey over 60 epochs, showing activation, checkpoint emissions, season effects, and fund reconciliation.

## Scenario Configuration

### Timeline (60 Epochs)

**Phase 1: Inactive (Epochs 1-5)**
- Only self stake: 300M CRNCH
- Below minimum delegated stake requirement
- No emissions received

**Phase 2: Activation (Epoch 6)**
- Receives 400M CRNCH delegated stake
- Total stake: 700M CRNCH
- Becomes ACTIVE - starts receiving emissions

**Phase 3: Base Emissions Only (Epochs 7-13)**
- Accumulating fund balances
- No checkpoint drains yet
- Rapid fund growth

**Phase 4: Checkpoints Active (Epochs 14-39)**
- Weekly checkpoints drain funds
- Emissions to crunchers, data providers, compute providers
- Fund balance reaches equilibrium

**Phase 5: Season (Epochs 40-50)**
- Additional 100M CRNCH per epoch (season boost)
- Higher emissions during this period
- Peak activity period

**Phase 6: Post-Season (Epochs 51-60)**
- Back to base emissions
- Stable checkpoint activity
- Mature steady state

### Protocol Parameters

```yaml
Base Emission: 315M CRNCH per epoch
Season Emission: +100M CRNCH per epoch (epochs 40-50)
Max Effective Stake: 10B CRNCH cap
Min Self Stake: 100M CRNCH
Min Active Stake: 300M CRNCH

Emission Distribution:
  - Coordinator: 40%
  - Delegator: 50%
  - Crunch Fund: 10%

Lock Percentages:
  - Coordinator Fund: 90% locked
  - Delegator Fund: 50% locked
  - Crunch Fund: 100% locked
```

### Checkpoint Configuration

```yaml
Frequency: Every epoch (weekly)
Start Epoch: 14
Participants:
  - 10 Crunchers
  - 2 Compute Providers
  - 3 Data Providers

Emission Amounts (per checkpoint):
  - Crunchers: ~8.5M CRNCH
  - Compute: ~1.7M CRNCH
  - Data: ~3.2M CRNCH
  - Total Drain: ~13.4M CRNCH/epoch
```

## Final State (Epoch 60)

### Stake Composition
```
Self Stake:        300,000,000 CRNCH
Delegated Stake:   400,000,000 CRNCH
Effective Stake:   700,000,000 CRNCH
```

### Fund Balances
```
Total Balance:     3,434,003,987 CRNCH
  Crunch Fund:     1,378,500,000 CRNCH (40.1%)
  Coordinator:     1,213,084,319 CRNCH (35.3%)
  Delegator:         842,419,668 CRNCH (24.5%)
```

### Lifetime Totals
```
Total Emissions:  13,869,996,003 CRNCH
Total Drains:        616,400,000 CRNCH
Net Accumulation: 13,253,596,003 CRNCH
```

### Current APRs
```
Coordinator APR:   2,336.31%
Delegator APR:     2,126.83%
```

## Generated Outputs

### Dashboards (PNG Images)

All dashboards saved to `output/dashboards/`:

1. **single_coordinator_full_journey.png** (370 KB)
   - 7-row comprehensive visualization
   - Stake evolution with activation threshold
   - Emissions timeline with season markers
   - Fund balance growth (4 fund types)
   - Checkpoint drains over time
   - APR evolution (coordinator & delegator)
   - Locked vs immediate distribution
   - Cumulative analysis (emissions, drains, balance)

2. **single_coordinator_reconciliation.png** (248 KB)
   - Fund change comparison (actual vs simple vs lock-adjusted)
   - Deviation analysis (simple formula vs lock-adjusted)
   - Locked emissions breakdown by fund type
   - Immediate distribution visualization
   - Demonstrates why fund balance ≠ emissions - drains

3. **single_coordinator_phase_comparison.png** (192 KB)
   - Side-by-side comparison of all 6 phases
   - Dual-axis charts (emissions/drains vs fund balance)
   - Phase-specific backgrounds for visual clarity

### Data Exports (CSV Files)

1. **single_coordinator_detailed_data.csv** (14 KB)
   - 60 records (one per epoch)
   - 45 metrics per epoch:
     - Stake metrics (self, delegated, effective, changes)
     - Emission metrics (coordinator, delegator, total, cumulative)
     - Lock breakdown (coord, deleg, crunch locked/immediate)
     - Fund balances (total, crunch, coordinator, delegator)
     - Fund changes (per epoch)
     - Drains (current, cumulative)
     - Reconciliation (simple vs lock-adjusted)
     - APR (reported, calculated, differences)
     - Phase and activity flags

2. **single_coordinator_phase_summary.csv** (630 B)
   - Aggregated statistics by phase
   - Total and mean emissions per phase
   - Total and mean drains per phase
   - Fund changes and final balances
   - Deviation metrics

## Phase-by-Phase Summary

### Inactive Phase (Epochs 1-5)
- **Emissions:** 0 CRNCH (coordinator not active)
- **Drains:** 0 CRNCH
- **Fund Balance:** 0 CRNCH
- **Status:** Waiting for delegated stake

### Activation Phase (Epoch 6)
- **Event:** 400M CRNCH delegated
- **Emissions:** 0 CRNCH (activation at end of epoch)
- **Effective Stake:** Jumps from 0 to 700M CRNCH

### Base Only Phase (Epochs 7-13)
- **Total Emissions:** 1,341,900,000 CRNCH
- **Mean per Epoch:** 191,700,000 CRNCH
- **Drains:** 0 CRNCH (checkpoints not started)
- **Fund Growth:** Rapid accumulation
- **APR:** ~187% coordinator, ~878% delegator

### Checkpoints Phase (Epochs 14-39)
- **Total Emissions:** 8,177,236,028 CRNCH
- **Mean per Epoch:** 314,508,309 CRNCH
- **Total Drains:** 348,400,000 CRNCH
- **Mean Drain:** 13,400,000 CRNCH/epoch
- **Status:** Equilibrium between emissions and drains
- **APR:** Stabilizes around 1,898%

### Season Phase (Epochs 40-50)
- **Total Emissions:** 4,570,531,755 CRNCH
- **Mean per Epoch:** 415,503,796 CRNCH (+100M season boost)
- **Total Drains:** 147,400,000 CRNCH
- **Season Boost Effect:** +32% emissions vs base
- **APR:** Peaks around 2,418-2,432%

### Post-Season Phase (Epochs 51-60)
- **Total Emissions:** 3,154,155,678 CRNCH
- **Mean per Epoch:** 315,415,568 CRNCH (back to base)
- **Total Drains:** 134,000,000 CRNCH
- **Status:** Mature steady state
- **APR:** ~2,336-2,127%

## Key Insights

### 1. Activation Threshold
- Coordinator remained inactive for epochs 1-6 despite having 300M self stake
- Required 300M minimum total stake to activate
- Once delegators arrived (400M at epoch 7), coordinator immediately activated
- **Visual:** Stake evolution chart shows clear threshold crossing

### 2. Fund Reconciliation
- **Simple formula fails:** `fund_balance ≠ emissions - drains`
- **Reason:** Lock percentages (90%/50%/100%)
- **Lock-adjusted formula succeeds:** Accounts for immediate distributions
- **Visual:** Reconciliation dashboard shows green line tracking actual perfectly

### 3. Checkpoint Impact
- Checkpoints started at epoch 14, draining ~13.4M/epoch
- Drains are small relative to emissions (4-5% drain ratio)
- Funds continue to grow despite drains
- During season, drains are ~3.5% of boosted emissions

### 4. Season Effect
- +100M CRNCH per epoch = +32% total emissions
- APR increased proportionally (+27% boost)
- Fund growth accelerated significantly
- Clear visual spike in all metrics during epochs 40-50

### 5. APR Behavior
- Very high APRs due to relatively low stake vs high emissions
- Coordinator: 2,336% annual
- Delegator: 2,127% annual (slightly lower due to 50% lock vs 90%)
- APRs increase over time as funds accumulate

### 6. Fund Composition
- Crunch fund dominates (40.1%) despite only 10% of emissions
  - Reason: 100% lock rate (no immediate distribution)
- Coordinator fund (35.3%) with 40% of emissions
  - 90% lock rate reduces total vs crunch
- Delegator fund (24.5%) with 50% of emissions
  - 50% lock rate results in smallest fund despite high emission %

## How to Use These Outputs

### For Analysis
1. **CSV files:** Import into Excel/Python for custom analysis
2. **Phase summary:** Quick overview of each period
3. **Detailed data:** Epoch-by-epoch breakdown for deep investigation

### For Visualization
1. **Full journey:** See complete 60-epoch lifecycle
2. **Reconciliation:** Understand lock percentages and fund dynamics
3. **Phase comparison:** Compare different operational periods side-by-side

### For Validation
1. Verify emissions match expected formulas
2. Confirm fund reconciliation with lock-adjusted calculations
3. Check APR calculations against manual formulas
4. Validate checkpoint drain behavior

## Technical Notes

### Metrics Tracked (45 per epoch)
- **Identifiers:** epoch, week, season, phase
- **Flags:** is_active, has_checkpoints, in_season
- **Stake:** self, delegated, total, effective, changes
- **Emissions:** coordinator, delegator, total, cumulative
- **Locks:** coordinator, delegator, crunch (locked & immediate)
- **Funds:** total, crunch, coordinator, delegator balances
- **Changes:** fund, crunch, coordinator, delegator changes
- **Drains:** current, cumulative
- **Reconciliation:** simple vs lock-adjusted expected vs actual
- **APR:** reported, calculated, differences

### Visualization Features
- **Phase backgrounds:** Color-coded regions for visual clarity
- **Dual-axis plots:** Emissions/drains on left, balances on right
- **Markers:** Data points visible on all line charts
- **Legends:** Comprehensive labeling of all metrics
- **Gridlines:** Easy value reading
- **High DPI:** 150 DPI for crisp rendering

### Formula Reference
See `docs/mathematical_formulas.md` for complete formula definitions:
- Effective stake calculation
- Emission distribution (3-step process)
- Fund reconciliation (with lock percentages)
- APR calculation

## Related Documentation
- **DEEP_AUDIT_FINDINGS.md:** Comprehensive audit results
- **DASHBOARD_GUIDE.md:** Multi-coordinator dashboard documentation
- **docs/mathematical_formulas.md:** Complete formula reference
- **docs/edge_cases.md:** Edge case handling

---

**Generated by:** `scripts/run_single_coordinator_deep_dive.py`
**Execution Time:** ~180 seconds
**Status:** ✅ Complete - All dashboards and data exports generated successfully
