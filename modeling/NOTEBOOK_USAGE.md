# Using the Emission Checkpoints Notebook

Quick guide to get started with the emission checkpoints interactive notebook.

## Launch the Notebook

```bash
cd modeling
uv run jupyter lab
```

Then open `notebooks/emission_checkpoints_demo.ipynb` from the file browser.

## What's in the Notebook

### Section 1: Basic Checkpoint Creation
Learn to create emission checkpoints manually and understand their structure.

### Section 2: Quick Simulation
Run a 1-year simulation with checkpoint draining strategies.

### Section 3: Analyze Checkpoints
Examine checkpoint details, distributions, and patterns.

### Section 4: Visualize Results
Generate comprehensive plots showing checkpoint impacts.

### Section 5: Custom Analysis
Create custom visualizations for crunch balance and checkpoint timing.

### Section 6: Distribution Breakdown
Analyze how tokens are distributed across participant types.

### Section 7: Strategy Experiments
Compare different draining strategies (aggressive, moderate, conservative).

### Section 8: Export Results
Save checkpoint data and simulation results to CSV files.

## Running the Entire Notebook

To run all cells at once:
1. Click **Kernel** → **Restart Kernel and Run All Cells**
2. Wait for execution to complete (takes ~1-2 minutes)
3. Scroll through to see all outputs and visualizations

## Key Outputs

The notebook generates:
- **Checkpoint details table**: Shows every checkpoint created
- **Distribution breakdown**: Pie chart and bar chart of token distributions
- **Balance charts**: Crunch balance over time with checkpoint markers
- **Strategy comparison**: Table comparing different draining strategies
- **CSV exports**: Data saved to `output/` directory

## Customizing the Simulation

### Change Simulation Length
```python
'total_epochs': 52,  # Change from 52 to any number
```

### Adjust Checkpoint Frequency
```python
'checkpoint_frequency': 4,  # Checkpoint every 4 weeks
```

### Modify Drain Percentage
```python
'drain_percentage': 0.7,  # Drain 70% of balance
```

### Change Participant Numbers
```python
'num_crunchers': 5,           # Number of crunchers
'num_compute_providers': 1,   # Number of compute providers
'num_data_providers': 1,      # Number of data providers
```

## Example: Testing Your Own Strategy

```python
# Add this to a new cell to test a custom strategy
custom_config = {
    'protocol': {
        'total_epochs': 104,  # 2 years
        'epochs_per_week': 1,
        'emissions': {
            'base_emission_per_epoch': 2_000_000,  # Higher emissions
            ...
        }
    },
    'coordinators': [{
        'name': 'My Strategy',
        'pubkey': 'CRD11111111111111111111111111111111111111111',
        'strategy': {
            'class': 'CheckpointDrainer',
            'params': {
                'checkpoint_frequency': 2,     # Every 2 weeks
                'drain_percentage': 0.9,       # Aggressive 90% drain
                'checkpoint_start_epoch': 10,  # Start after 10 weeks
                ...
            }
        }
    }]
}

# Run simulation
engine = SimulationEngine(config_dict=custom_config)
engine.setup()
df = engine.run()

# Visualize
plot_simulation_results(df, ['My Strategy'])
plt.show()
```

## Common Use Cases

### 1. Test Weekly Draining
Set `checkpoint_frequency: 1` and `checkpoint_start_epoch: 4`

### 2. Model Conservative Approach
Set `drain_percentage: 0.4` (only drain 40%)

### 3. Compare Multiple Strategies
Run simulations with different configs and compare results

### 4. Long-term Analysis
Set `total_epochs: 260` (5 years) to see long-term patterns

## Tips

- **Start small**: Test with 26 epochs (6 months) first
- **One change at a time**: Modify one parameter to see its effect
- **Save your work**: Use File → Save to save the notebook
- **Export data**: Use the CSV export cells to save results
- **Create copies**: File → Make a Copy to preserve original

## Next Steps

After completing the notebook:

1. **Run the full demo script**:
   ```bash
   uv run python run_emission_checkpoint_demo.py
   ```

2. **Create custom scenarios**:
   - Copy `scenarios/emission_checkpoint_demo.yaml`
   - Modify parameters
   - Run with `SimulationEngine(config_path='your_scenario.yaml')`

3. **Read the documentation**:
   - `EMISSION_CHECKPOINTS.md`: Full technical documentation
   - `README.md`: General modeling guide

4. **Experiment with other notebooks**:
   - `strategy_simulation_example.ipynb`: Multi-coordinator competition
   - `real_season_analysis.ipynb`: Season-based emissions

## Support

If you encounter issues:
- Check `notebooks/README.md` for troubleshooting
- Review error messages in notebook output
- Restart the kernel if things get stuck
- Try with a smaller simulation first

Enjoy exploring the tokenomics! 🎯
