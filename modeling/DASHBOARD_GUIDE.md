# Coordinator Dashboard Guide

## Overview

The `coordinator_dashboard.ipynb` notebook provides comprehensive visual analytics for deep inspection of tokenomics calculations, showing **where and why** apparent "inconsistencies" occur.

## What Gets Visualized

### Per-Coordinator Dashboards (18 panels each)

Each coordinator gets a full-page dashboard with:

#### Row 1: Overview Metrics
- **Summary Card** - Key statistics: stake, emissions, fund balances, APRs

#### Row 2: Core Metrics Trends
1. **Stake Composition** - Self, delegated, and effective stake over time
2. **Emission Deviation** - Shows why emissions deviate 20-30% from simple proportionality
3. **APR Trends** - Coordinator and delegator APR evolution

#### Row 3: Fund Balance Evolution
4. **Fund Balance Timeline** - Total, crunch, coordinator, and delegator funds

#### Row 4: Fund Reconciliation Deep Dive
5. **Fund Change Analysis** - Actual vs expected (simple) vs expected (with locks)
6. **Locked vs Immediate** - Shows why fund balance ≠ total emissions
7. **Emission Flows** - Inflows (emissions) vs outflows (drains) vs net

#### Row 5: Precision & Accuracy Analysis
8. **Reconciliation Accuracy** - Compares simple formula errors vs lock-adjusted errors
9. **APR Precision** - Shows calculation differences (should be < 0.03%)
10. **Stake % vs Emission %** - Visualizes multi-step emission process effect

#### Row 6: Key Findings Summary
11. **Summary Statistics Card** - Quantified analysis of deviations and improvements

### Cross-Coordinator Comparison Dashboard

Shows all coordinators side-by-side:
- Emission deviation patterns
- APR comparison (coordinator & delegator)
- Fund balance growth
- Effective stake competition
- Emission share distribution
- Fund reconciliation accuracy

## How to Use

### 1. Run the Notebook

```bash
cd modeling/notebooks
jupyter notebook coordinator_dashboard.ipynb
```

Or use VS Code's Jupyter extension.

### 2. Execute All Cells

The notebook will:
1. Load simulation data
2. Build enhanced analytics dataset (40+ metrics per epoch)
3. Generate per-coordinator dashboards (one per coordinator)
4. Generate cross-coordinator comparison dashboard
5. Export data to CSV files

### 3. Review Outputs

**Visual Outputs:**
- `output/dashboards/{coordinator_name}_dashboard.png` - Full dashboard per coordinator
- `output/dashboards/cross_coordinator_comparison.png` - Comparison view

**Data Exports:**
- `output/dashboard_data.csv` - Complete dataset with all metrics
- `output/dashboard_summary.csv` - Summary statistics per coordinator

## Key Visualizations Explained

### 1. Emission Deviation Chart

**What it shows:** Percentage deviation from simple proportional distribution

**Why it matters:**
- Visualizes the 3-step emission process effect
- Shows deviations of 20-30% are NORMAL
- Green zone = expected deviation range

**What to look for:**
- ✅ Deviations within ±30% (green zone)
- ⚠️ Deviations > 50% (investigate config)

### 2. Fund Reconciliation Charts

**What they show:**
- **Left**: Actual fund change vs expected (simple vs with locks)
- **Middle**: Breakdown of locked vs immediate distributions
- **Right**: Emission inflows vs drain outflows

**Why they matter:**
- Explains why `emissions - drains ≠ fund_balance`
- Shows impact of lock percentages (90%/50%/100%)
- Tracks fund health over time

**What to look for:**
- Green line (with locks) should track blue line (actual) closely
- Red line (simple) will deviate significantly - this is expected
- Locked vs immediate chart shows "missing" emissions

### 3. APR Precision Chart

**What it shows:** Difference between calculated and reported APR

**Why it matters:**
- Validates APR calculation accuracy
- Shows expected precision differences (fixed-point vs floating-point)

**What to look for:**
- ✅ Differences < 0.03% (expected)
- ⚠️ Differences > 0.1% (investigate)

### 4. Stake % vs Emission % Chart

**What it shows:** Effective stake proportion vs emission proportion

**Why it matters:**
- Visualizes multi-step emission process
- Shows why they don't match 1:1

**What to look for:**
- Gap between the two lines = multi-step process effect
- Larger gaps with different self/delegated ratios

## Understanding the Metrics

### Emission Metrics

| Metric | What It Means | Expected Value |
|--------|---------------|----------------|
| `emission_deviation_pct` | % deviation from simple proportional | -30% to +30% |
| `simple_expected_emission` | If emissions were simply proportional | For comparison only |
| `total_emission` | Actual emissions received | Varies |

### Fund Reconciliation Metrics

| Metric | What It Means | Expected Value |
|--------|---------------|----------------|
| `actual_fund_change` | Real change in fund balance | Varies |
| `simple_expected_change` | If using `emissions - drains` | Will mismatch |
| `locked_expected_change` | Accounting for lock % | Should match actual |
| `total_locked` | Amount added to funds | < total_emission |
| `total_immediate` | Amount distributed immediately | > 0 |

### APR Metrics

| Metric | What It Means | Expected Value |
|--------|---------------|----------------|
| `coordinator_apr` | Reported coordinator APR | Varies |
| `calculated_coord_apr` | Manually calculated APR | Should match ±0.03% |
| `coord_apr_diff` | Difference between them | < 0.03% |

## Common Patterns & What They Mean

### Pattern 1: Large Emission Deviations

**Observation:** Emissions deviate 20-30% from stake proportion

**Explanation:** Multi-step emission process:
1. Base share ∝ effective stake
2. Split by self/delegated ratio
3. Apply config percentages

**Action:** None - this is expected!

### Pattern 2: Fund Balance Doesn't Match "Emissions - Drains"

**Observation:** `total_balance ≠ lifetime_emissions - lifetime_drains`

**Explanation:** Lock percentages
- Only 90% of coordinator emissions added to fund
- Only 50% of delegator emissions added to fund
- 10-50% distributed immediately, never enters fund

**Action:** Use lock-adjusted formula instead

### Pattern 3: APR Shows Small Differences

**Observation:** Calculated APR = 55.02%, Reported APR = 55.03%

**Explanation:** Precision differences
- Rust uses fixed-point (FRAC_64)
- Python uses floating-point
- Rounding at different stages

**Action:** None if < 0.03% - this is acceptable!

## Customization

### Modify Dashboard Layout

Edit the `create_coordinator_dashboard()` function to:
- Add/remove panels
- Change chart types
- Adjust color schemes
- Add custom metrics

### Change Analysis Period

Filter the dataset before visualization:

```python
# Only show epochs 20-40
coord_data_filtered = coord_data[(coord_data['epoch'] >= 20) & (coord_data['epoch'] <= 40)]
fig = create_coordinator_dashboard(coord_idx, coord_name, coord_data_filtered)
```

### Export Different Formats

```python
# High-resolution PNG
fig.savefig(output_file, dpi=300, bbox_inches='tight')

# PDF
fig.savefig(output_file.with_suffix('.pdf'), bbox_inches='tight')

# SVG (vector)
fig.savefig(output_file.with_suffix('.svg'), bbox_inches='tight')
```

## Troubleshooting

### Issue: "No module named 'crunch_sim'"

**Solution:** Ensure you're running from the notebooks directory and parent path is added

### Issue: Charts look cramped

**Solution:** Adjust figure size in first cell:
```python
plt.rcParams['figure.figsize'] = (24, 18)  # Increase as needed
```

### Issue: Too much data (slow rendering)

**Solution:** Sample epochs or filter date range:
```python
# Take every 5th epoch
coord_data_sampled = coord_data[coord_data['epoch'] % 5 == 0]
```

## Best Practices

1. **Run full simulation first** - Dashboards need complete data
2. **Check summary card** - Quick health check before diving deep
3. **Compare with deep_audit.py** - Dashboards visualize what deep_audit.py verifies
4. **Focus on patterns, not noise** - Small variations are expected
5. **Use cross-coordinator view** - Spot systemic issues vs coordinator-specific

## References

- **Mathematical Formulas:** `docs/mathematical_formulas.md`
- **Deep Audit Findings:** `DEEP_AUDIT_FINDINGS.md`
- **Audit Script:** `scripts/deep_audit.py`
- **Edge Cases:** `docs/edge_cases.md`

## Quick Insights Checklist

When reviewing a dashboard, check:

- [ ] Emission deviations within ±30% ✅
- [ ] Lock-adjusted reconciliation tracks actual closely ✅
- [ ] APR precision < 0.03% ✅
- [ ] No negative fund balances ✅
- [ ] Fund composition adds up to total ✅
- [ ] Stake % and emission % show expected gap ✅

If all checkmarks pass → Protocol working as designed! 🎉

---

**Created:** December 20, 2025
**For:** CrunchDAO Protocol Tokenomics Analysis
**Notebook:** `notebooks/coordinator_dashboard.ipynb`
