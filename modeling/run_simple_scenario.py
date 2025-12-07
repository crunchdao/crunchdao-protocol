"""
Run simple scenario with improved plotting.
"""
import sys
from engine import SimulationEngine
from plotting_utils import (
    plot_simulation_results,
    plot_stake_composition,
    plot_comparative_metrics,
    print_summary_stats
)
import matplotlib.pyplot as plt

# Load and setup simulation
engine = SimulationEngine(
    config_path='scenarios/simple_scenario.yaml'
)

engine.setup()
print(engine.get_summary())

# Run simulation
df = engine.run()

# Get coordinator names
coordinator_names = [coord['name'] for coord in engine.coordinators]

# Print summary statistics
print_summary_stats(df, coordinator_names)

# Create comprehensive dashboard
fig1, _ = plot_simulation_results(
    df,
    coordinator_names=coordinator_names,
    title="Simple Scenario: 3 Coordinators with Equal Delegation"
)

# Create stake composition plot
fig2, _ = plot_stake_composition(
    df,
    coordinator_names=coordinator_names
)

# Create comparative metrics
fig3, _ = plot_comparative_metrics(
    df,
    coordinator_names=coordinator_names
)

# Save plots instead of showing (for headless execution)
fig1.savefig('plots/simple_scenario_dashboard.png', dpi=150, bbox_inches='tight')
fig2.savefig('plots/simple_scenario_composition.png', dpi=150, bbox_inches='tight')
fig3.savefig('plots/simple_scenario_metrics.png', dpi=150, bbox_inches='tight')

print("\n✓ Plots saved to plots/ directory")
print("  - simple_scenario_dashboard.png")
print("  - simple_scenario_composition.png")
print("  - simple_scenario_metrics.png")
