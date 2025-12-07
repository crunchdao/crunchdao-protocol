# Coordinator Pool Simulation Plotting Guide

## Overview

The `plotting_utils.py` module provides dynamic plotting functions that work with any number of coordinators. All plots automatically detect the number of coordinators from the simulation data.

## Quick Start

```python
from engine import SimulationEngine
from plotting_utils import (
    plot_simulation_results,
    plot_stake_composition,
    plot_comparative_metrics,
    print_summary_stats
)

# Run simulation
engine = SimulationEngine(config_path='scenarios/simple_scenario.yaml')
engine.setup()
df = engine.run()

# Get coordinator names
coordinator_names = [coord['name'] for coord in engine.coordinators]

# Print statistics
print_summary_stats(df, coordinator_names)

# Create plots
plot_simulation_results(df, coordinator_names)
plot_stake_composition(df, coordinator_names)
plot_comparative_metrics(df, coordinator_names)
```

## Available Functions

### 1. `plot_simulation_results(df, coordinator_names, title, figsize)`

Main dashboard with 6 subplots:
- **Total Stake Over Time**: Shows how total stake evolves for each coordinator
- **Delegated Stake from Others**: Shows delegations received (the NEW plot you requested!)
- **Effective Stake**: Shows effective stake after applying max cap
- **Fund Balances**: Shows accumulated rewards over time
- **Final Stake Distribution**: Bar chart comparing self-stake vs delegations
- **Final Fund Breakdown**: Stacked bar chart showing fund composition

### 2. `plot_stake_composition(df, coordinator_names, title, figsize)`

Stacked area charts showing the composition of stake (self-stake vs delegations) for each coordinator over time. Creates one subplot per coordinator.

### 3. `plot_comparative_metrics(df, coordinator_names, title, figsize)`

Comparative analysis with 4 subplots:
- **Total vs Effective Stake**: Final comparison
- **Delegation Leverage**: Ratio of total stake to self-stake
- **Total Accumulated Rewards**: Final fund balances
- **Stake Growth**: Growth percentage from initial activation

### 4. `print_summary_stats(df, coordinator_names)`

Prints detailed statistics including:
- Final stakes (self, delegated, total, effective)
- Delegation leverage ratio
- Fund breakdown (crunch, coordinator, delegator)

## Key Features

✓ **Dynamic**: Works with any number of coordinators (1, 2, 3, 10, etc.)
✓ **Delegated Stake Plot**: Dedicated plot for delegation tracking
✓ **Color-coded**: Uses distinct colors for each coordinator
✓ **Customizable**: All functions accept custom titles and figure sizes
✓ **Publication-ready**: High DPI, clean layouts, proper labels

## Example: Running Simple Scenario

```bash
cd /Users/philippwassibauer/workspace/crunchdao-protocol/modeling
.venv/bin/python run_simple_scenario.py
```

This will:
1. Load the simple scenario configuration
2. Run the simulation
3. Print summary statistics
4. Generate and save 3 comprehensive plot files

## Fixed Issues

### Issue 1: Unequal Delegation
**Problem**: All stakers were delegating to coordinator 0 only

**Solution**: Updated `scenarios/simple_scenario.yaml` to distribute stakers equally:
```yaml
staker_groups:
  - name: "stakers_coord0"
    count: 5
    strategy:
      class: "LazyStaker"
      params:
        coordinator_index: 0  # Delegates to coordinator 0

  - name: "stakers_coord1"
    count: 5
    strategy:
      class: "LazyStaker"
      params:
        coordinator_index: 1  # Delegates to coordinator 1

  - name: "stakers_coord2"
    count: 5
    strategy:
      class: "LazyStaker"
      params:
        coordinator_index: 2  # Delegates to coordinator 2
```

### Issue 2: Hardcoded Plotting
**Problem**: Plotting code was hardcoded for exactly 2 coordinators

**Solution**: Created dynamic plotting functions that automatically detect and plot all coordinators

## Output Files

When you run `run_simple_scenario.py`, it creates:
- `plots/simple_scenario_dashboard.png` - Main 6-panel dashboard
- `plots/simple_scenario_composition.png` - Stake composition area charts
- `plots/simple_scenario_metrics.png` - Comparative metrics analysis

## Tips

1. **For Jupyter Notebooks**: Use `plt.show()` instead of `fig.savefig()`
2. **For Scripts**: Use `fig.savefig()` for headless execution
3. **Custom Names**: Always pass coordinator names for better labels
4. **Large Simulations**: Increase `figsize` for readability with many coordinators
