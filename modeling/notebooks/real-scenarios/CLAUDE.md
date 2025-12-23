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

In the notebooks we need these KPIs mapped out over epochs and aggregate: 

Total Stake
Effective Stake
Global APR
Global Emissions 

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

### Cell 1: Title and Overview (Markdown)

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

### Cell 2: Setup and Imports (Code)

```python
import sys
sys.path.append('../..')

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
from pathlib import Path

# Import simulation engine
from crunch_sim.engine import SimulationEngine

# Set plotting style
sns.set_style("whitegrid")
plt.rcParams['figure.figsize'] = (14, 8)
plt.rcParams['figure.dpi'] = 100

print("✓ Imports successful")
```

**Your job:**
- Use this exact template
- Don't add unnecessary imports

### Cell 3: Configuration (Code)

```python
# Scenario configuration
SCENARIO_NAME = "[scenario_file_name_without_extension]"
SCENARIO_FILE = Path(f"../../scenarios/{SCENARIO_NAME}.yaml")
OUTPUT_DIR = Path(f"../../output/{SCENARIO_NAME}")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

print(f"Scenario: {SCENARIO_NAME}")
print(f"Config file: {SCENARIO_FILE}")
print(f"Output directory: {OUTPUT_DIR}")
print(f"✓ Configuration loaded")
```

**Your job:**
- Set SCENARIO_NAME to match the YAML file
- Verify the YAML file exists (read it to confirm)

### Cell 4: Load and Inspect Configuration (Code)

```python
# Load simulation engine
engine = SimulationEngine.from_yaml(str(SCENARIO_FILE))

print("=" * 60)
print("PROTOCOL PARAMETERS")
print("=" * 60)
print(f"Total epochs: {engine.protocol_config.total_epochs}")
print(f"Base emission per epoch: {engine.protocol_config.base_emission_per_epoch:,} CRNCH")
print(f"Max effective stake: {engine.protocol_config.max_effective_stake:,} CRNCH")
print(f"Coordinator fund %: {engine.protocol_config.coordinator_fund_percentage}%")
print(f"Staker fund %: {engine.protocol_config.staker_fund_percentage}%")

print("\n" + "=" * 60)
print("COORDINATORS")
print("=" * 60)
for i in range(len(engine.coordinators)):
    coord_config = engine.coordinators[i]
    print(f"\nCoordinator {i}: {coord_config.get('name', 'Unnamed')}")
    emission = coord_config.get('emission_config', {})
    print(f"  Emission split: {emission.get('coordinator_percentage', 0)}% coord, "
          f"{emission.get('staker_percentage', 0)}% stakers, "
          f"{emission.get('crunch_fund_percentage', 0)}% crunch fund")
    strategy = coord_config.get('strategy', {})
    print(f"  Strategy: {strategy.get('class', 'None')}")

if hasattr(engine, 'seasons') and engine.seasons:
    print("\n" + "=" * 60)
    print("SEASONS")
    print("=" * 60)
    for season in engine.seasons:
        print(f"  {season.get('name', 'Unnamed')}: Epoch {season['start_epoch']}-{season['end_epoch']}")
        print(f"    Emission: {season['epoch_emission']:,} CRNCH/epoch")
        print(f"    Coordinators: {season.get('coordinators', [])}")

print("\n✓ Configuration loaded successfully")
```

**Your job:**
- This displays key parameters for the user to verify
- Adapt the display logic if there are unique config elements

### Cell 5: Run Simulation (Code)

```python
print("=" * 60)
print("RUNNING SIMULATION")
print("=" * 60)
print(f"Simulating {engine.protocol_config.total_epochs} epochs...")

# Run the simulation
engine.run()

print(f"\n✓ Simulation complete!")
print(f"  Final epoch: {engine.current_epoch}")
print(f"  Total events: {len(engine.pool.get_all_events())}")
```

**Your job:**
- Keep it simple
- Just run the simulation and confirm completion

### Cell 6: Extract Data (Code)

```python
# Extract data from simulation
df_emissions = engine.get_emissions_dataframe()
df_stakes = engine.get_stakes_dataframe()
df_fund_balances = engine.get_fund_balances_dataframe()
df_apr = engine.get_apr_dataframe()

print("=" * 60)
print("DATA EXTRACTION SUMMARY")
print("=" * 60)
print(f"Emissions records: {len(df_emissions)}")
print(f"Stake records: {len(df_stakes)}")
print(f"Fund balance records: {len(df_fund_balances)}")
print(f"APR records: {len(df_apr)}")
print("\n✓ Data extraction complete")
```

**Your job:**
- Extract all standard dataframes
- If custom data is needed, add it here

### Cell 7: Summary Statistics (Code + Markdown header)

**First add markdown:**
```markdown
## Summary Statistics
```

**Then code:**
```python
print("=" * 60)
print("SUMMARY STATISTICS")
print("=" * 60)

# Total emissions
total_emissions = df_emissions['total_emission'].sum()
print(f"\nTotal emissions: {total_emissions:,} CRNCH")

# Per-coordinator breakdown
print("\nPer-Coordinator Summary:")
for coord_idx in range(len(engine.coordinators)):
    coord_name = engine.coordinators[coord_idx].get('name', f'Coordinator {coord_idx}')

    # Emissions received
    coord_emissions = df_emissions[df_emissions['coordinator'] == coord_idx]['coordinator_emission'].sum()
    staker_emissions = df_emissions[df_emissions['coordinator'] == coord_idx]['staker_emission'].sum()
    crunch_emissions = df_emissions[df_emissions['coordinator'] == coord_idx]['crunch_emission'].sum()

    # Final balances
    final_balance = df_fund_balances[df_fund_balances['coordinator'] == coord_idx].iloc[-1]

    # Final stake
    final_stake = df_stakes[df_stakes['coordinator'] == coord_idx].iloc[-1]

    print(f"\n{coord_name} (Index {coord_idx}):")
    print(f"  Emissions received:")
    print(f"    Coordinator: {coord_emissions:,} CRNCH")
    print(f"    Stakers: {staker_emissions:,} CRNCH")
    print(f"    Crunch fund: {crunch_emissions:,} CRNCH")
    print(f"  Final fund balances:")
    print(f"    Coordinator: {final_balance['coordinator_balance']:,} CRNCH")
    print(f"    Delegator: {final_balance['delegator_balance']:,} CRNCH")
    print(f"    Crunch: {final_balance['crunch_balance']:,} CRNCH")
    print(f"  Final stake:")
    print(f"    Total: {final_stake['total_stake']:,} CRNCH")
    print(f"    Effective: {final_stake['effective_stake']:,} CRNCH")
    print(f"    Active: {final_stake['is_active']}")
```

**Your job:**
- Provide comprehensive summary statistics
- Break down by coordinator
- Include all key metrics

### Cell 8: Visualizations Section Header (Markdown)

```markdown
## Visualizations

The following plots visualize the key dynamics of this scenario.
```

### Cell 9+: Create Required Plots

**For EVERY scenario, create these plots:**

#### Plot 1: Effective Stake Evolution

**Markdown:**
```markdown
### Effective Stake Evolution

This plot shows how stake (total, effective, self, delegated) evolved for each coordinator over time.
```

**Code:**
```python
fig, axes = plt.subplots(len(engine.coordinators), 1,
                         figsize=(14, 6 * len(engine.coordinators)),
                         squeeze=False)

for coord_idx in range(len(engine.coordinators)):
    ax = axes[coord_idx, 0]
    coord_data = df_stakes[df_stakes['coordinator'] == coord_idx]
    coord_name = engine.coordinators[coord_idx].get('name', f'Coordinator {coord_idx}')

    ax.plot(coord_data['epoch'], coord_data['total_stake'],
            label='Total Stake', linewidth=2)
    ax.plot(coord_data['epoch'], coord_data['effective_stake'],
            label='Effective Stake', linewidth=2, linestyle='--')
    ax.plot(coord_data['epoch'], coord_data['self_stake'],
            label='Self Stake', linewidth=1.5, alpha=0.7)
    ax.plot(coord_data['epoch'], coord_data['delegated_stake'],
            label='Delegated Stake', linewidth=1.5, alpha=0.7)

    ax.set_xlabel('Epoch')
    ax.set_ylabel('Stake (CRNCH)')
    ax.set_title(f'{coord_name} - Stake Evolution')
    ax.legend()
    ax.grid(True, alpha=0.3)

plt.tight_layout()
plt.savefig(OUTPUT_DIR / 'stake_evolution.png', dpi=300, bbox_inches='tight')
plt.show()

print(f"✓ Saved to {OUTPUT_DIR / 'stake_evolution.png'}")
```

#### Plot 2: Fund Balances

**Markdown:**
```markdown
### Fund Balances Over Time

Shows how the three fund buckets (coordinator, delegator, crunch) evolved over time.
```

**Code:**
```python
fig, axes = plt.subplots(len(engine.coordinators), 1,
                         figsize=(14, 6 * len(engine.coordinators)),
                         squeeze=False)

for coord_idx in range(len(engine.coordinators)):
    ax = axes[coord_idx, 0]
    coord_data = df_fund_balances[df_fund_balances['coordinator'] == coord_idx]
    coord_name = engine.coordinators[coord_idx].get('name', f'Coordinator {coord_idx}')

    ax.fill_between(coord_data['epoch'], 0, coord_data['coordinator_balance'],
                     label='Coordinator Fund', alpha=0.6)
    ax.fill_between(coord_data['epoch'], coord_data['coordinator_balance'],
                     coord_data['coordinator_balance'] + coord_data['delegator_balance'],
                     label='Delegator Fund', alpha=0.6)
    ax.fill_between(coord_data['epoch'],
                     coord_data['coordinator_balance'] + coord_data['delegator_balance'],
                     coord_data['total_balance'],
                     label='Crunch Fund', alpha=0.6)

    ax.set_xlabel('Epoch')
    ax.set_ylabel('Balance (CRNCH)')
    ax.set_title(f'{coord_name} - Fund Balances')
    ax.legend()
    ax.grid(True, alpha=0.3)

plt.tight_layout()
plt.savefig(OUTPUT_DIR / 'fund_balances.png', dpi=300, bbox_inches='tight')
plt.show()

print(f"✓ Saved to {OUTPUT_DIR / 'fund_balances.png'}")
```

#### Plot 3: APR Comparison

**Markdown:**
```markdown
### APR Comparison

Compares the APR for stakers across all coordinators.
```

**Code:**
```python
fig, ax = plt.subplots(figsize=(14, 6))

for coord_idx in range(len(engine.coordinators)):
    coord_data = df_apr[df_apr['coordinator'] == coord_idx]
    coord_name = engine.coordinators[coord_idx].get('name', f'Coordinator {coord_idx}')

    ax.plot(coord_data['epoch'], coord_data['staker_apr'],
            label=f'{coord_name}', linewidth=2)

ax.set_xlabel('Epoch')
ax.set_ylabel('Staker APR (%)')
ax.set_title('Staker APR Comparison Across Coordinators')
ax.legend()
ax.grid(True, alpha=0.3)

plt.tight_layout()
plt.savefig(OUTPUT_DIR / 'apr_comparison.png', dpi=300, bbox_inches='tight')
plt.show()

print(f"✓ Saved to {OUTPUT_DIR / 'apr_comparison.png'}")
```

**Your job for plots:**
- ALWAYS create these three plots for every scenario
- Add scenario-specific plots as needed (checkpoints, seasons, etc.)
- Always save to OUTPUT_DIR with descriptive names
- Always include markdown headers explaining each plot

### Cell N-2: Analysis and Findings (Markdown)

```markdown
## Key Findings

### Finding 1: [Title]

[Detailed description of what was observed in the data]

**Evidence:**
- [Specific data point from the simulation]
- [Another data point]

**Interpretation:**
[What this means for the protocol design]

### Finding 2: [Title]

...

## Edge Cases Observed

[List any edge cases or unexpected behaviors]

1. **[Edge Case Name]**
   - **When:** Epoch X to Y
   - **What happened:** [Description]
   - **Expected?** [Yes/No and why]
   - **Reference:** [Link to edge_cases.md if applicable]
```

**Your job:**
- Analyze the data and identify key findings
- Note any unexpected behaviors
- Reference design docs when interpreting results

### Cell N-1: Validation (Markdown)

```markdown
## Design Validation

**Reference:** [Link to relevant section in modeling/docs/Crunch Tokenomics Design.md]

**Validation Checklist:**

- ✅ **[Expected behavior 1]:** PASS - [evidence]
- ✅ **[Expected behavior 2]:** PASS - [evidence]
- ⚠️ **[Unexpected observation]:** NEEDS REVIEW - [description]
- ❌ **[Failed expectation]:** FAIL - [what went wrong]
```

**Your job:**
- Cross-reference with design documentation
- Mark each validation point with ✅, ⚠️, or ❌
- Provide evidence for each claim

### Cell N: Conclusions (Markdown)

```markdown
## Conclusions

[Summary of the analysis - 2-3 paragraphs]

## Recommendations

1. [Recommendation based on findings]
2. [Another recommendation]

## Next Steps

- [ ] [Follow-up analysis needed]
- [ ] [Parameter adjustment to test]
- [ ] [Documentation update required]
```

**Your job:**
- Synthesize findings into actionable conclusions
- Provide specific recommendations
- Suggest follow-up work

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

Add this additional plot:

**Markdown:**
```markdown
### Checkpoint Events

Shows when checkpoints were created and how much was drained.
```

**Code:**
```python
# Extract checkpoint data from context or engine
# Plot checkpoint timing and amounts
```

### If Analyzing Seasons

Add season period shading to all time-series plots:

```python
# Add to each plot
if hasattr(engine, 'seasons') and engine.seasons:
    for season in engine.seasons:
        ax.axvspan(season['start_epoch'], season['end_epoch'],
                  alpha=0.2, color='yellow', label='Season Period')
```

## Important Constants

Always use these when working with percentages:

```python
FRAC_64 = 1_000_000_000  # 100% in FRAC_64 format

# Convert between formats
def frac64_to_pct(value):
    return (value / FRAC_64) * 100

def pct_to_frac64(pct):
    return int((pct / 100) * FRAC_64)
```

## Quality Standards

Before finalizing the notebook:

1. **Execute all cells top to bottom** - ensure no errors
2. **Verify all plots saved** - check OUTPUT_DIR
3. **Check for completeness** - all required sections present
4. **Validate findings** - cross-reference with design docs
5. **Clear outputs** - all print statements should be informative

## Common Mistakes to Avoid

1. ❌ Don't hardcode paths - use Path objects
2. ❌ Don't skip markdown explanations - always explain what you're doing
3. ❌ Don't use absolute numbers for emission percentages - use FRAC_64
4. ❌ Don't ignore unexpected results - investigate and document them
5. ❌ Don't forget to save plots - every plot needs `plt.savefig()`

## Reference Documentation

When creating notebooks, consult:

- **Formulas:** `modeling/docs/mathematical_formulas.md`
- **Edge cases:** `modeling/docs/edge_cases.md`
- **Design doc:** `modeling/docs/Crunch Tokenomics Design.md`
- **Example scenarios:** Check `modeling/scenarios/*.yaml`
