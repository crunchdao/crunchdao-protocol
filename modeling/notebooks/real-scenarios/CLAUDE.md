# Instructions for Claude: Creating Scenario Analysis Notebooks

This file provides instructions to Claude Code on how to create standardized Jupyter notebooks for analyzing CrunchDAO Protocol tokenomics scenarios.

## When to Use These Instructions

Apply these instructions when the user requests:
- "Create a notebook to analyze [scenario]"
- "Analyze the [scenario] configuration"
- "Run a simulation for [scenario]"
- "Create a notebook for [description]"

## Your Workflow

### Step 1: Understand the Request

Before creating anything, clarify:

1. **What scenario?**
   - Is there an existing YAML file in `scenarios/`?
   - Or should you create a new scenario configuration?

2. **What's the focus?**
   - Single coordinator analysis?
   - Multi-coordinator competition?
   - Season impact?
   - APR calculations and simulations
   - Edge case investigation?

3. **What questions need answering?**
   - If unclear, ask the user: "What specific questions should this analysis answer?"

### Step 2: Determine File Location and Name

**File naming pattern:** `{scenario-type}_{brief-description}.ipynb`

Examples:
- `coordinator_activation_sequence.ipynb`
- `multi_coordinator_season_comparison.ipynb`
- `checkpoint_draining_weekly.ipynb`

**Location:** Always place in `modeling/notebooks/real-scenarios/`

### Step 3: Create the Notebook Structure

The notebook structure relies heavily on top level metrics we need to monitor over time. 
All metrics should be calculated from the actual data within the coordinator_pool objects. 
Where possible avoid implementing any bookkeeping and logic outside of the coordinator_pool. Point out when you plan to not do that for consideration. 
Where possible move repeated code away from the notebook and into the notebook_helpers.py file to keep it concise. 

In the notebooks we need these KPIs mapped out over epochs and aggregate: 

Total Stake
Effective Stake
Global APR
Global Emissions (per category)

For each Coordinator: 
* Total Stake
* Effective Stake
* Is coordinator active (defined by when coordinator drops below minimum stake requirements)
* Delegator/Coordinator APR
* Emissions Received in Last Epoch
* Emissions Spent in last Epoch (categorised)
* Fund Statistics
** Total Fund
** Crunch Fund
** Delegator Fund
** Coordinator Fund

Use the **exact structure** below for every notebook. Do not deviate unless the user explicitly requests it.
Move repeated modules into modules that can be used in IPYNB to drastically reduce the amount needed to read to understand what is going on.

## Standard Notebook Template

### Overview

**Streamlined Approach:** All boilerplate code has been consolidated into `crunch_sim/notebook_helpers.py`.

**Benefits:**
- Notebooks are now **5 cells** for standard analysis (can add optional custom analysis cells if needed)
- Each cell has a clear, focused purpose
- Less cognitive overhead for the user
- Standard KPIs are always calculated the same way
- Easy to maintain and update

**Standard Notebook Structure (5 cells):**
1. **Cell 0**: Title and Overview (markdown)
2. **Cell 1**: Combined setup, run, config, summary (code)
3. **Cell 2**: Visualizations header (markdown)
4. **Cell 3**: Dashboard generation (code)
5. **Cell 4**: Key Findings (markdown)

**Optional additions:**
- Custom analysis cells can be added between Cell 3 (dashboards) and Cell 4 (Key Findings) for scenario-specific deep-dives
- Cell 5+: Conclusions section (optional, at the end)

**Module: `crunch_sim/notebook_helpers.py`**

This module provides:
- `initialize_scenario()` - Setup, imports, config loading
- `display_scenario_config()` - Display protocol and coordinator settings
- `run_and_extract_data()` - Run simulation and extract all dataframes
- `calculate_summary_statistics()` - Comprehensive stats for all coordinators
- `plot_standard_kpis()` - Generate all standard plots in one call
- `create_kpi_summary_table()` - Create a pandas DataFrame with KPI summary

**Standard KPIs tracked** (as per requirements):
- **Global:** Total Stake, Effective Stake, Global APR, Global Emissions
- **Per Coordinator:** Total Stake, Effective Stake, Is Active, Delegator/Coordinator APR, Emissions Received, Emissions Spent, Fund Statistics (Total, Crunch, Delegator, Coordinator)

All metrics are calculated directly from `coordinator_pool` objects - no external bookkeeping.

### Cell 0: Title and Overview (Markdown)

```markdown
# [Descriptive Scenario Title]

**Purpose:** [1-2 sentences explaining what this notebook analyzes]

**Scenario File:** `../../scenarios/[scenario_name].yaml`

**Key Questions:**
- [Question 1 this analysis will answer]
- [Question 2 this analysis will answer]
- [Question 3 this analysis will answer]

**Key Definitions:**
- [Things implemented in the scenario to simulate some of the questions topics]

**Expected Outcomes:**
- [What we expect to see based on design docs]
- [Another expected behavior]

---
```

**Your job:**
- Write a clear, specific purpose statement
- List 3-5 concrete questions the analysis will answer
- State expected outcomes based on the design docs (consult `modeling/docs/Crunch Tokenomics Design.md`)

### Cell 1: Initialize, Run, and Summarize (Code)

**IMPORTANT: Always combine initialization, simulation, AND summary statistics into a single code cell.**

This single cell does everything: setup → run simulation → display results.

```python
import sys
from pathlib import Path

# Add parent directories to path so we can import crunch_sim
if '../..' not in sys.path:
    sys.path.append('../..')

from crunch_sim.notebook_helpers import (
    initialize_scenario,
    display_scenario_config,
    run_and_extract_data,
    calculate_summary_statistics,
    plot_standard_kpis,
    create_kpi_summary_table
)

# Initialize scenario (silent - just setup)
engine, output_dir = initialize_scenario("[scenario_name]")

# Run simulation and get results dataframe (this produces logs)
df = run_and_extract_data(engine)

# Display configuration AFTER simulation completes
print("\n")
display_scenario_config(engine)

# Display summary statistics AFTER simulation completes
print("\n")
calculate_summary_statistics(engine, df)

# Create summary table
summary_table = create_kpi_summary_table(engine, df)
display(summary_table)
```

**Your job:**
- Replace `[scenario_name]` with the actual scenario name (without .yaml extension)
- The path setup allows importing crunch_sim from the notebook location
- This **single combined cell** handles:
  1. Imports and path setup
  2. Scenario initialization
  3. Simulation execution (with progress logs)
  4. Configuration display (after logs)
  5. Summary statistics (after logs)
  6. KPI summary table
- **Order matters**: Config and statistics display AFTER simulation logs complete for cleaner output
- Keep everything in one cell - user runs once and sees complete results

### Cell 2: Visualizations Header (Markdown)

```markdown
## Visualizations

Comprehensive tiled dashboards showing all key metrics at a glance.
```

**Your job:**
- This is a simple header cell to introduce the visualizations section

### Cell 3: Dashboard Generation (Code)

```python
from crunch_sim.notebook_helpers import (
    plot_global_metrics_dashboard,
    plot_coordinator_metrics_dashboard
)

# Generate overview dashboards (concise, tiled visualizations)
print("Generating overview dashboards with all key metrics...")
print("\nGlobal Metrics: Total Stake, Effective Stake, Global Emissions, Global APR")
plot_global_metrics_dashboard(engine, df, output_dir, include_seasons=True)

print("\nPer-Coordinator Metrics: Activity Status, APR, Emissions Received, Emissions Spent")
for i in range(len(engine.coordinators)):
    plot_coordinator_metrics_dashboard(engine, df, output_dir, coordinator_index=i, include_seasons=True)
```

**Your job:**
- This creates TWO types of dashboards:

  **1. Global Metrics Dashboard (2x2 grid):**
  - Total Stake across all coordinators
  - Total Effective Stake
  - Global Emissions per epoch
  - Global Weighted APR (coordinator & delegator)

  **2. Per-Coordinator Metrics Dashboard (2x2 grid for each coordinator):**
  - Activity Status (visual indicator of active/inactive epochs)
  - APR Over Time (coordinator vs delegator)
  - Emissions Received per Epoch (stacked: coordinator, delegator, crunch)
  - Fund Balances Over Time (stacked: coordinator fund, delegator fund, crunch fund)

- All dashboards are automatically saved as PNG files to output_dir
- Set `include_seasons=False` if you don't want season shading

**These dashboards provide ALL the key metrics required by CLAUDE.md:**
- ✅ Total Stake
- ✅ Effective Stake
- ✅ Global APR
- ✅ Global Emissions
- ✅ Is coordinator active
- ✅ Delegator/Coordinator APR
- ✅ Emissions Received in Last Epoch (by category: coordinator, delegator, crunch)
- ✅ Emissions Spent in last Epoch (shown in emissions received - crunch category)
- ✅ Fund Statistics (Total Fund, Crunch Fund, Delegator Fund, Coordinator Fund - all shown in panel 4)

### Cell 4: Key Findings (Markdown)

```markdown
## Key Findings

### Finding 1: [Title]

[Detailed description of what was observed in the data]

**Evidence:**
- [Specific data point from the simulation]
- [Reference to specific plot or metric]

**Interpretation:**
[What this means for the protocol design]

### Finding 2: [Title]

[Continue for all major findings...]

## Edge Cases Observed

[List any edge cases or unexpected behaviors]

1. **[Edge Case Name]**
   - **When:** Epoch X to Y
   - **What happened:** [Description]
   - **Expected?** [Yes/No and why]
   - **Reference:** See `modeling/docs/edge_cases.md` section [X]

## Design Validation

**Reference:** `modeling/docs/Crunch Tokenomics Design.md` section [X]

- ✅ **[Expected behavior 1]:** PASS - [evidence from data]
- ✅ **[Expected behavior 2]:** PASS - [evidence from data]
- ⚠️ **[Unexpected observation]:** NEEDS REVIEW - [description]
- ❌ **[Failed expectation]:** FAIL - [what went wrong and why]
```

**Your job:**
- Analyze the data and identify 3-5 key findings
- Note any edge cases or unexpected behaviors
- Validate against design documentation
- Reference specific plots, metrics, or data points as evidence
- Mark validation points with ✅ (pass), ⚠️ (needs review), or ❌ (fail)

### Cell 5+: Conclusions (Markdown) - OPTIONAL

**CRITICAL: Before finishing, validate that the simulation works correctly!**

```markdown
## Conclusions

[2-3 paragraph summary synthesizing all findings and their implications for the protocol]

## Recommendations

1. **[Recommendation 1]:** [Specific actionable recommendation based on findings]
2. **[Recommendation 2]:** [Another recommendation]
3. **[Recommendation 3]:** [If applicable]

## Next Steps

- [ ] [Follow-up analysis needed - be specific]
- [ ] [Parameter adjustment to test - specify what to change]
- [ ] [Documentation update required - specify where]
```

**Your job:**
- Write a concise summary of all findings
- Provide 2-4 specific, actionable recommendations
- List concrete next steps with checkboxes

## Special Cases

### If Creating a New Scenario YAML

If the user wants you to create a new scenario configuration:

1. **Ask clarifying questions:**
   - How many coordinators?
   - What emission splits?
   - Staker behavior (static, dynamic)?
   - Seasons needed?
   - Checkpoint configuration?

2. **Create YAML in `modeling/scenarios/`** following the pattern from existing scenarios

3. **Verify percentages:**
   - Coordinator emission splits must sum to 100
   - Checkpoint emission percentages must sum to 1_000_000_000 (FRAC_64)

4. **Then proceed with notebook creation**

### If Analyzing Checkpoints

Add checkpoint-specific plots in an optional custom analysis cell (insert after Cell 3):

```python
# Example: Checkpoint event timeline
import matplotlib.pyplot as plt

if hasattr(engine, 'emission_checkpoints') and engine.emission_checkpoints:
    fig, ax = plt.subplots(figsize=(14, 6))

    for coord_idx in range(len(engine.coordinators)):
        coord_checkpoints = [cp for cp in engine.emission_checkpoints
                            if cp.coordinator_index == coord_idx]
        epochs = [cp.epoch for cp in coord_checkpoints]
        amounts = [cp.total_amount for cp in coord_checkpoints]

        ax.scatter(epochs, amounts, label=f'Coordinator {coord_idx}', s=100, alpha=0.7)

    ax.set_xlabel('Epoch')
    ax.set_ylabel('Amount Drained (CRNCH)')
    ax.set_title('Checkpoint Events Timeline')
    ax.legend()
    ax.grid(True, alpha=0.3)

    plt.tight_layout()
    plt.show()
```

### If Analyzing Seasons

Season shading is **automatically** added by `plot_standard_kpis()` if `include_seasons=True` (which is the default). No additional code needed.

If you need to add season shading to custom plots, use:

```python
if hasattr(engine, 'seasons') and engine.seasons:
    for season in engine.seasons:
        ax.axvspan(season['start_epoch'], season['end_epoch'],
                  alpha=0.15, color='yellow', label='Season', zorder=0)
```

## Important Constants

The FRAC_64 constant and conversion functions are defined in `crunch_sim/notebook_helpers.py`. If you need them for custom calculations:

```python
FRAC_64 = 1_000_000_000  # 100% in FRAC_64 format

# Convert between formats
def frac64_to_pct(value):
    return (value / FRAC_64) * 100

def pct_to_frac64(pct):
    return int((pct / 100) * FRAC_64)
```

### Epoch Drain Rate

**CRITICAL: The protocol drains 10% of fund balances per epoch when checkpoints are created.**

- **Constant:** `EPOCH_DRAIN_RATE = FRAC_64 / 10` (defined in Rust code: `programs/coordinator-pool/src/constants.rs`)
- **Value:** 10% per epoch
- **Applies to:** All three fund types (Coordinator Fund, Delegator Fund, Crunch Fund)
- **Purpose:** Gradual, sustainable distribution; prevents sudden fund depletion; maintains operational buffers

**When you see checkpoint draining in simulation results:**
- A crunch fund balance of 400,000 CRNCH will drain 40,000 CRNCH (10%), not 400,000 CRNCH (100%)
- This is **intentional protocol design**, not a bug
- Fund balances will show a "sawtooth" pattern: gradual accumulation followed by 10% drains

**Reference:** See `modeling/docs/Crunch Tokenomics Design.md` section "How Coordinator and Delegator emissions from funds are calculated" for detailed explanation and rationale.

## Quality Standards

Before finalizing the notebook:

1. **Execute all cells top to bottom** - ensure no errors
2. **Verify all plots display** - check that visualizations render correctly
3. **Check for completeness** - all required sections present
4. **Validate findings** - cross-reference with design docs
5. **Clear outputs** - all print statements should be informative

## CRITICAL: Scenario Validation

**Before returning the notebook to the user, you MUST validate the scenario works correctly!**

### Validation Checklist

Run through these checks after creating the notebook:

1. **✅ Coordinator has emissions**
   - Check summary statistics output
   - Verify `Total Coordinator Emissions` > 0
   - Verify `Total Staker Emissions` > 0
   - If emissions are 0, the coordinator is not active - fix the scenario!

2. **✅ Expected Outcomes are met**
   - Review the **Expected Outcomes** section in Cell 1
   - Check that each expected behavior is observed in the data
   - If outcomes differ from expectations, add a **Key Observations** section to Cell 1 explaining why

3. **✅ Key Definitions are accurate**
   - Verify the **Key Definitions** match the actual scenario configuration
   - Check activation epochs, checkpoint timing, season periods
   - Update if there are discrepancies

4. **✅ Plots display correctly**
   - All 4 standard KPI plots should render
   - Data should be visible (not all zeros)
   - Season shading should appear if seasons are configured

### If Validation Fails

**If coordinator has 0 emissions:**
- Check `min_activation_selfstake` and `min_active_stake` in the YAML
- Ensure coordinator's `initial_self_stake` meets both thresholds
- Common fix: Lower thresholds to 10_000 (like working examples)
- Verify delegators are configured in `staker_groups`

**If Expected Outcomes don't match reality:**
- **DO NOT** change the scenario to match expectations
- **INSTEAD**: Add a **Key Observations** section to Cell 1 (markdown):

```markdown
**Key Observations:**
- [Observation 1 explaining unexpected behavior]
- [Observation 2 explaining why expectations differed]
```

### Example: Adding Key Observations

If the coordinator is expected to be inactive until epoch 5, but is actually active from epoch 1:

```markdown
**Key Observations:**
- Coordinator becomes active at epoch 1 (not epoch 5 as initially expected) because self-stake of 200K exceeds both min_activation_selfstake (10K) and min_active_stake (10K)
- Delegators arriving at epoch 5 increase total stake but don't change active status
- This is correct protocol behavior - coordinator activates as soon as minimum thresholds are met
```

## Common Mistakes to Avoid

1. ❌ **Don't reimplement boilerplate** - Use `notebook_helpers.py` functions instead
2. ❌ **Don't skip markdown explanations** - Always explain what custom analysis does
3. ❌ **Don't use absolute numbers for emission percentages** - Use FRAC_64 format (1_000_000_000 = 100%)
4. ❌ **Don't ignore unexpected results** - Investigate and document them in Key Findings
5. ❌ **Don't create custom plots without saving** - All plots should be saved to `output_dir`
6. ❌ **Don't duplicate code** - If you're repeating logic, create a helper function
7. ❌ **Don't skip validation** - Always cross-reference findings with design docs
8. ❌ **Don't mistake 10% drain rate for a bug** - Checkpoints drain 10% of fund balances per epoch, not 100%. This is intentional protocol design (EPOCH_DRAIN_RATE constant). If you see small checkpoint drains, verify it's 10% before reporting as an issue.

## Reference Documentation

When creating notebooks, consult:

- **Formulas:** `modeling/docs/mathematical_formulas.md`
- **Edge cases:** `modeling/docs/edge_cases.md`
- **Design doc:** `modeling/docs/Crunch Tokenomics Design.md`
- **Example scenarios:** Check `modeling/scenarios/*.yaml`
