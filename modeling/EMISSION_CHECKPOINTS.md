# Emission Checkpoints in Tokenomics Modeling

This document describes the emission checkpoint functionality added to the CrunchDAO tokenomics modeling system.

## Overview

Emission checkpoints represent the real-world usage of the protocol where coordinators periodically distribute their accumulated crunch fund balances to:
- **Crunchers** (70%): Competition participants who submit models
- **Compute Providers** (20%): Infrastructure providers who run computations
- **Data Providers** (10%): Providers who supply training and validation data

## Implementation

### 1. Rust Python Bindings (`modeling/src/lib.rs`)

#### New Classes
- `EmissionCheckpointParticipant`: Represents a participant (ID + reward amount)
- `EmissionCheckpoint`: Complete checkpoint record with epoch, coordinator, amounts, and participant lists

#### Methods
- `CoordinatorPool.drain_crunch_balance(coordinator_index, amount)`: Safely drains crunch balance
- Direct checkpoint creation in Python for modeling purposes

**Note**: For modeling purposes, checkpoints are tracked without actually modifying the Rust state. The real on-chain implementation would modify balances when checkpoints are processed.

### 2. Checkpoint Drainer Strategy (`crunch_sim/strategies/coordinator/checkpoint_drainer.py`)

A coordinator strategy that periodically creates emission checkpoints:

**Parameters**:
- `checkpoint_frequency`: How often to create checkpoints (in epochs)
- `checkpoint_start_epoch`: When to start creating checkpoints
- `drain_percentage`: Percentage of crunch balance to drain each time (0.0-1.0)
- `num_crunchers`: Number of crunchers to distribute to
- `num_compute_providers`: Number of compute providers
- `num_data_providers`: Number of data providers

### 3. Visualization (`crunch_sim/plotting_utils.py`)

#### Updated Existing Plots
- Main dashboard now shows checkpoint drains as markers on fund balance chart

#### New Plot: `plot_emission_checkpoints()`
4-panel analysis:
1. **Checkpoint Drains Over Time**: Scatter plot showing when and how much was drained
2. **Cumulative Drains**: Line chart tracking total drains over time
3. **Crunch Balance with Checkpoints**: Balance chart with checkpoint markers
4. **Total Drains by Coordinator**: Bar chart comparing total distributions

#### Updated Statistics
`print_summary_stats()` now includes:
- Total drains amount
- Number of checkpoints created
- Average drain per checkpoint

## Demo Scenario

Run the demonstration:

```bash
cd modeling
uv run python run_emission_checkpoint_demo.py
```

The demo simulates 104 weeks (~2 years) with 3 coordinators:

### Coordinator 1: Active Drainer
- Drains **80%** of crunch balance every **7 weeks**
- Starts draining at week 2
- Distributes to 5 crunchers, 1 compute provider, 1 data provider
- Demonstrates active, frequent distributions

### Coordinator 2: Conservative Drainer
- Drains **60%** of crunch balance every **14 weeks**
- Starts draining at week 3
- Distributes to 8 crunchers, 2 compute providers, 1 data provider
- Demonstrates less frequent, more conservative approach

### Coordinator 3: Accumulator (No Drains)
- Never creates checkpoints
- Accumulates crunch fund balance over time
- Comparison baseline showing no distribution

## Example Output

```
Epoch 21: Active Drainer
  Total drained:               693,322
  Crunchers:                         5
    Total to crunchers:        485,325
  Compute Providers:                 1
    Total to compute:          138,665
  Data Providers:                    1
    Total to data:              69,332
```

## Generated Plots

The demo generates two plots in `modeling/plots/`:

1. **emission_checkpoint_overview.png**: 6-panel dashboard with overall simulation results
   - Shows checkpoint drains as markers on the fund balance chart

2. **emission_checkpoint_analysis.png**: 4-panel detailed checkpoint analysis
   - Drain events over time
   - Cumulative drains
   - Balance evolution with checkpoints
   - Total drains comparison

## Usage in Custom Scenarios

To use emission checkpoints in your own scenarios:

```yaml
coordinators:
  - name: "My Coordinator"
    pubkey: "..."
    emission_config:
      coordinator_percentage: 30
      staker_percentage: 50
      crunch_fund_percentage: 20  # Higher allocation to crunch fund
    strategy:
      class: "CheckpointDrainer"
      params:
        initial_self_stake: 500_000
        start_epoch: 0
        checkpoint_frequency: 7        # Weekly checkpoints
        checkpoint_start_epoch: 14     # Start after 2 weeks
        drain_percentage: 0.8          # Drain 80% each time
        num_crunchers: 5
        num_compute_providers: 1
        num_data_providers: 1
```

## Integration with Engine

The simulation engine automatically:
1. Tracks all emission checkpoints in `engine.emission_checkpoints` list
2. Records drain amounts in data columns: `coord{i}_checkpoint_drains` and `coord{i}_cumulative_drains`
3. Makes engine reference available to strategies via context
4. Integrates checkpoint data into visualization

## Technical Notes

### Memory Safety
- Used `Box::new()` to allocate large `EmissionCheckpointsBuffer` on heap (several MB)
- Used `unsafe { std::mem::zeroed() }` for safe initialization of large coordinator pool struct
- Checkpoint creation happens entirely in Python to avoid Rust memory issues during modeling

### Modeling vs. Reality
- **Modeling**: Checkpoints are tracked for analysis without modifying Rust state balances
- **On-chain**: Checkpoints would trigger actual token distributions and balance modifications
- This separation allows clean modeling while maintaining realistic checkpoint behavior tracking

## Future Enhancements

Potential additions:
1. Variable distribution percentages (not fixed 70/20/10 split)
2. Dynamic participant lists based on actual competition results
3. Minimum balance thresholds before draining
4. Checkpoint scheduling based on completion events rather than fixed intervals
5. Integration with actual on-chain checkpoint data for historical analysis

## Related Files

- `scenarios/emission_checkpoint_demo.yaml`: Demo configuration
- `run_emission_checkpoint_demo.py`: Demo script
- `crunch_sim/strategies/coordinator/checkpoint_drainer.py`: Strategy implementation
- `crunch_sim/plotting_utils.py`: Visualization functions
- `modeling/src/lib.rs`: Rust Python bindings
