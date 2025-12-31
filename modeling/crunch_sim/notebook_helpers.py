"""
Notebook helper functions to reduce boilerplate code in scenario analysis notebooks.

This module provides convenience functions for:
- Initializing scenarios
- Running simulations and extracting data
- Displaying configurations and statistics
- Plotting standard KPIs
"""

import sys
from pathlib import Path
from typing import Dict, Tuple, Optional

import numpy as np
import pandas as pd

# Configure matplotlib for non-interactive use BEFORE importing pyplot
# This prevents hanging in Jupyter notebooks
import matplotlib
matplotlib.use('Agg')  # Non-interactive backend
import matplotlib.pyplot as plt
import seaborn as sns

# Import IPython display for showing images in notebooks
try:
    from IPython.display import Image, display
    IPYTHON_AVAILABLE = True
except ImportError:
    IPYTHON_AVAILABLE = False

# Ensure parent directory is in path for imports
if '../..' not in sys.path:
    sys.path.append('../..')

from crunch_sim.engine import SimulationEngine
import crunch_modeling


# Configure plotting defaults
sns.set_style("whitegrid")
plt.rcParams['figure.figsize'] = (14, 8)
plt.rcParams['figure.dpi'] = 100


def initialize_scenario(scenario_name: str) -> Tuple[SimulationEngine, Path]:
    """
    Initialize a scenario by loading the YAML configuration and creating output directory.

    Args:
        scenario_name: Name of the scenario YAML file (without .yaml extension)

    Returns:
        Tuple of (SimulationEngine, output_directory_path)

    Example:
        engine, output_dir = initialize_scenario("single_coordinator_detailed")
    """
    # Try to find the modeling directory (handles both notebook and root execution)
    import os
    current_dir = Path.cwd()

    # Check if we're in the modeling directory
    if current_dir.name == 'modeling':
        modeling_dir = current_dir
    # Check if we're in a subdirectory of modeling
    elif 'modeling' in [p.name for p in current_dir.parents]:
        modeling_dir = [p for p in current_dir.parents if p.name == 'modeling'][0]
    else:
        # Assume current directory and look for scenarios/
        modeling_dir = current_dir

    scenario_file = modeling_dir / "scenarios" / f"{scenario_name}.yaml"
    output_dir = modeling_dir / "output" / scenario_name
    output_dir.mkdir(parents=True, exist_ok=True)

    print(f"📁 Scenario: {scenario_name}")
    print(f"📄 Config file: {scenario_file}")
    print(f"💾 Output directory: {output_dir}")

    # Load simulation engine
    engine = SimulationEngine(config_path=str(scenario_file))
    engine.setup()

    print(f"✓ Scenario initialized successfully\n")

    return engine, output_dir


def display_scenario_config(engine: SimulationEngine) -> None:
    """
    Display the scenario configuration in a formatted way.

    Args:
        engine: SimulationEngine instance
    """
    print(engine.get_summary())


def run_and_extract_data(engine: SimulationEngine) -> pd.DataFrame:
    """
    Run the simulation and return the results DataFrame.

    IMPORTANT: This function may hang in Jupyter notebooks due to Rust binding conflicts.
    Use run_scenario_subprocess() instead for Jupyter compatibility.

    Args:
        engine: SimulationEngine instance

    Returns:
        DataFrame with simulation results containing all metrics

    Example:
        df = run_and_extract_data(engine)
    """
    print("=" * 70)
    print("RUNNING SIMULATION")
    print("=" * 70)
    print(f"Simulating {engine.total_epochs} epochs...")

    # Run the simulation
    df = engine.run()

    print(f"\n✓ Simulation complete!")
    print(f"  Total epochs: {len(df)}")
    print(f"  Emission checkpoints created: {len(engine.emission_checkpoints)}")
    print()

    return df


def run_scenario_subprocess(scenario_name: str, force_rerun: bool = False) -> Tuple[pd.DataFrame, Path]:
    """
    Run a simulation scenario in a subprocess to avoid Jupyter kernel hanging.

    This is the RECOMMENDED way to run simulations in Jupyter notebooks, as it avoids
    conflicts between the Rust bindings and Jupyter's event loop.

    Args:
        scenario_name: Name of the scenario YAML file (without .yaml extension)
        force_rerun: If True, always run simulation. If False, load from cache if available.

    Returns:
        Tuple of (DataFrame with results, output directory path)

    Example:
        df, output_dir = run_scenario_subprocess("high_demand_5_coordinators")
    """
    import subprocess
    import os

    # Determine paths
    current_dir = Path.cwd()
    if current_dir.name == 'modeling':
        modeling_dir = current_dir
    elif 'modeling' in [p.name for p in current_dir.parents]:
        modeling_dir = [p for p in current_dir.parents if p.name == 'modeling'][0]
    else:
        modeling_dir = current_dir

    output_dir = modeling_dir / "output" / scenario_name
    output_dir.mkdir(parents=True, exist_ok=True)
    results_file = output_dir / "simulation_results.csv"

    # Check if we can use cached results
    if not force_rerun and results_file.exists():
        print(f"📁 Loading cached results from {results_file}")
        df = pd.read_csv(results_file)
        print(f"✓ Loaded {len(df)} epochs from cache")
        return df, output_dir

    # Run simulation in subprocess
    print("=" * 70)
    print("RUNNING SIMULATION IN SUBPROCESS")
    print("=" * 70)
    print(f"Scenario: {scenario_name}")
    print(f"Output: {output_dir}")
    print()

    # Find Python interpreter in virtual environment
    venv_python = modeling_dir / ".venv" / "bin" / "python"
    if not venv_python.exists():
        venv_python = "python"  # Fallback to system python

    scenario_file = modeling_dir / "scenarios" / f"{scenario_name}.yaml"

    # Create subprocess command
    subprocess_code = f"""
import sys
from pathlib import Path

# Add modeling directory to path
sys.path.insert(0, '{modeling_dir}')

from crunch_sim import SimulationEngine

print('Loading scenario: {scenario_name}')
engine = SimulationEngine(config_path='{scenario_file}')

print('Running setup...')
engine.setup()

print(f'Running simulation: {{engine.total_epochs}} epochs...')
df = engine.run()

print(f'Saving results to: {results_file}')
df.to_csv('{results_file}', index=False)

print(f'✓ Completed {{len(df)}} epochs')
print(f'✓ Results saved to {results_file}')
"""

    # Run subprocess
    result = subprocess.run(
        [str(venv_python), '-c', subprocess_code],
        capture_output=True,
        text=True,
        cwd=str(modeling_dir)
    )

    # Print subprocess output
    if result.stdout:
        print(result.stdout)

    # Check for errors
    if result.returncode != 0:
        print(f"\n❌ SIMULATION FAILED")
        print("=" * 70)
        if result.stderr:
            print("Error output:")
            print(result.stderr)
        raise Exception(f"Simulation subprocess failed with code {result.returncode}")

    # Load results
    print(f"\n📊 Loading results from {results_file}")
    df = pd.read_csv(results_file)

    print("=" * 70)
    print("SIMULATION COMPLETE")
    print("=" * 70)
    print(f"✓ Total epochs: {len(df)}")
    print(f"✓ Columns: {len(df.columns)}")
    print(f"✓ Output directory: {output_dir}")
    print()

    return df, output_dir


def calculate_summary_statistics(engine: SimulationEngine, df: pd.DataFrame) -> None:
    """
    Calculate and display comprehensive summary statistics.

    This function prints:
    - Global metrics (total stake, effective stake, global APR, global emissions)
    - Per-coordinator summary (emissions, fund balances, stake, APR)
    - Checkpoint drain analysis

    Args:
        engine: SimulationEngine instance
        df: DataFrame from run_and_extract_data()
    """
    # Global metrics first
    print_global_metrics(engine, df)

    # Per-coordinator breakdown
    print("=" * 70)
    print("PER-COORDINATOR SUMMARY")
    print("=" * 70)

    for i, coord in enumerate(engine.coordinators):
        coord_name = coord['name']
        final_row = df.iloc[-1]

        # Stake metrics
        final_self_stake = final_row[f'coord{i}_self_stake']
        final_other_stake = final_row[f'coord{i}_other_stake']
        final_total_stake = final_row[f'coord{i}_total_stake']
        final_effective_stake = final_row[f'coord{i}_effective_stake']

        # Fund balances
        final_coordinator_fund = final_row[f'coord{i}_fund_coordinator_balance']
        final_delegator_fund = final_row[f'coord{i}_fund_delegator_balance']
        final_crunch_fund = final_row[f'coord{i}_fund_crunch_balance']
        final_total_fund = final_row[f'coord{i}_fund_balance']

        # Emissions
        total_coordinator_emissions = df[f'coord{i}_coordinator_emissions'].sum()
        total_delegator_emissions = df[f'coord{i}_delegator_emissions'].sum()
        total_crunch_emissions = df[f'coord{i}_crunch_emissions'].sum()

        # Average APR
        avg_coordinator_apr = df[f'coord{i}_coordinator_apr'].mean()
        avg_delegator_apr = df[f'coord{i}_delegator_apr'].mean()

        # Activity status
        epochs_active = len(df[df[f'coord{i}_coordinator_emissions'] > 0])
        is_active = final_row[f'coord{i}_coordinator_emissions'] > 0

        print(f"\n{coord_name} (Index {i}):")
        print(f"  Status: {'ACTIVE' if is_active else 'INACTIVE'} ({epochs_active}/{len(df)} epochs active)")
        print(f"  Total emissions:")
        print(f"    Coordinator: {total_coordinator_emissions:,} CRNCH")
        print(f"    Stakers: {total_delegator_emissions:,} CRNCH")
        print(f"    Crunch: {total_crunch_emissions:,} CRNCH")
        print(f"  Final fund balances:")
        print(f"    Coordinator: {final_coordinator_fund:,} CRNCH")
        print(f"    Delegator: {final_delegator_fund:,} CRNCH")
        print(f"    Crunch: {final_crunch_fund:,} CRNCH")
        print(f"    Total: {final_total_fund:,} CRNCH")
        print(f"  Final stake:")
        print(f"    Self: {final_self_stake:,} CRNCH")
        print(f"    Delegated: {final_other_stake:,} CRNCH")
        print(f"    Total: {final_total_stake:,} CRNCH")
        print(f"    Effective: {final_effective_stake:,} CRNCH")
        print(f"  Average APR:")
        print(f"    Coordinator APR: {avg_coordinator_apr:.2f}%")
        print(f"    Staker APR: {avg_delegator_apr:.2f}%")

    print()

    # Checkpoint drain analysis
    print_checkpoint_drain_analysis(engine, df)


def plot_global_metrics_dashboard(
    engine: SimulationEngine,
    df: pd.DataFrame,
    output_dir: Path,
    include_seasons: bool = True
) -> None:
    """
    Create a comprehensive global metrics dashboard with 4 key metrics tiled in a grid.

    Metrics shown:
    1. Total Stake over time
    2. Total Effective Stake over time
    3. Global Emissions per epoch
    4. Global Weighted APR over time

    Args:
        engine: SimulationEngine instance
        df: DataFrame from run_and_extract_data()
        output_dir: Path to save plots
        include_seasons: Whether to shade season periods in plots
    """
    print("\n📊 Creating Global Metrics Dashboard...")

    num_coords = len(engine.coordinators)

    # Helper function to add season shading
    def add_season_shading(ax):
        if include_seasons and hasattr(engine, 'seasons') and engine.seasons:
            for season in engine.seasons:
                ax.axvspan(season['start_epoch'], season['end_epoch'],
                          alpha=0.15, color='yellow', zorder=0)

    # Calculate global metrics for each epoch
    global_total_stake = df[[f'coord{i}_total_stake' for i in range(num_coords)]].sum(axis=1)
    global_effective_stake = df[[f'coord{i}_effective_stake' for i in range(num_coords)]].sum(axis=1)

    # Calculate weighted global APR for each epoch
    global_coordinator_apr = []
    global_delegator_apr = []

    for idx, row in df.iterrows():
        # Coordinator APR weighted by self stake
        coord_aprs = [(row[f'coord{i}_coordinator_apr'], row[f'coord{i}_self_stake'])
                      for i in range(num_coords)]
        total_self_stake = sum(stake for _, stake in coord_aprs)
        weighted_coord_apr = sum(apr * stake for apr, stake in coord_aprs) / total_self_stake if total_self_stake > 0 else 0
        global_coordinator_apr.append(weighted_coord_apr)

        # Delegator APR weighted by delegated stake
        del_aprs = [(row[f'coord{i}_delegator_apr'], row[f'coord{i}_other_stake'])
                    for i in range(num_coords)]
        total_other_stake = sum(stake for _, stake in del_aprs)
        weighted_del_apr = sum(apr * stake for apr, stake in del_aprs) / total_other_stake if total_other_stake > 0 else 0
        global_delegator_apr.append(weighted_del_apr)

    # Calculate total fund balances across all coordinators
    global_fund_balance = sum(df[f'coord{i}_fund_balance'] for i in range(len(engine.coordinators)))

    # Calculate liquidity metrics
    # Total Locked = Stakes + Fund Balances
    total_locked = global_total_stake + global_fund_balance

    # Cumulative emissions
    cumulative_emissions = df['total_emission'].cumsum()

    # Net circulating = Cumulative Emissions - Total Locked
    net_circulating = cumulative_emissions - total_locked

    # Calculate flow rates (change per epoch)
    emission_rate = df['total_emission']
    locked_rate = total_locked.diff().fillna(0)  # Change in locked funds per epoch
    net_flow_rate = emission_rate - locked_rate

    # Create 2x3 grid
    fig, ((ax1, ax2), (ax3, ax4), (ax5, ax6)) = plt.subplots(3, 2, figsize=(16, 15))
    fig.suptitle('Global Metrics Dashboard', fontsize=16, fontweight='bold')

    # Row 1, Panel 1: Total Stake
    add_season_shading(ax1)
    ax1.plot(df['epoch'], global_total_stake, linewidth=2, color='#2E86AB', label='Total Stake')
    ax1.fill_between(df['epoch'], 0, global_total_stake, alpha=0.3, color='#2E86AB')
    ax1.set_xlabel('Epoch')
    ax1.set_ylabel('Total Stake (CRNCH)')
    ax1.set_title('Total Stake Across All Coordinators')
    ax1.grid(True, alpha=0.3)
    ax1.legend()

    # Row 1, Panel 2: Total Effective Stake
    add_season_shading(ax2)
    ax2.plot(df['epoch'], global_effective_stake, linewidth=2, color='#A23B72', label='Effective Stake')
    ax2.fill_between(df['epoch'], 0, global_effective_stake, alpha=0.3, color='#A23B72')
    ax2.set_xlabel('Epoch')
    ax2.set_ylabel('Effective Stake (CRNCH)')
    ax2.set_title('Total Effective Stake Across All Coordinators')
    ax2.grid(True, alpha=0.3)
    ax2.legend()

    # Row 2, Panel 3: Global Emissions
    add_season_shading(ax3)
    ax3.plot(df['epoch'], df['total_emission'], linewidth=2, color='#F18F01', label='Total Emissions')
    ax3.fill_between(df['epoch'], 0, df['total_emission'], alpha=0.3, color='#F18F01')
    ax3.set_xlabel('Epoch')
    ax3.set_ylabel('Emissions (CRNCH)')
    ax3.set_title('Global Emissions per Epoch')
    ax3.grid(True, alpha=0.3)
    ax3.legend()

    # Row 2, Panel 4: Global Weighted APR
    add_season_shading(ax4)
    ax4.plot(df['epoch'], global_coordinator_apr, linewidth=2, label='Coordinator APR', color='#2E86AB')
    ax4.plot(df['epoch'], global_delegator_apr, linewidth=2, label='Delegator APR', color='#A23B72')
    ax4.set_xlabel('Epoch')
    ax4.set_ylabel('APR (%)')
    ax4.set_title('Global Weighted APR')
    ax4.grid(True, alpha=0.3)
    ax4.legend()

    # Row 3, Panel 5: Cumulative Liquidity Flow
    add_season_shading(ax5)
    ax5.plot(df['epoch'], cumulative_emissions, linewidth=2.5, color='#2E86AB', label='Cumulative Emissions')
    ax5.plot(df['epoch'], total_locked, linewidth=2.5, color='#D62828', label='Total Locked (Stakes + Funds)')
    ax5.plot(df['epoch'], net_circulating, linewidth=2.5, color='#06A77D', label='Net Circulating', linestyle='--')
    ax5.axhline(y=0, color='gray', linestyle=':', alpha=0.5)
    ax5.set_xlabel('Epoch')
    ax5.set_ylabel('CRNCH')
    ax5.set_title('Cumulative Liquidity Flow (Net Emission vs Absorption)')
    ax5.grid(True, alpha=0.3)
    ax5.legend()

    # Row 3, Panel 6: Liquidity Flow Rate (per epoch)
    add_season_shading(ax6)
    ax6.plot(df['epoch'], emission_rate, linewidth=2, color='#2E86AB', label='Emission Rate', alpha=0.8)
    ax6.plot(df['epoch'], locked_rate, linewidth=2, color='#D62828', label='Lock Rate (Δ Locked)', alpha=0.8)
    ax6.plot(df['epoch'], net_flow_rate, linewidth=2.5, color='#06A77D', label='Net Flow Rate', linestyle='--')
    ax6.axhline(y=0, color='gray', linestyle=':', alpha=0.5)
    ax6.set_xlabel('Epoch')
    ax6.set_ylabel('CRNCH per Epoch')
    ax6.set_title('Liquidity Flow Rate (Epoch-by-Epoch)')
    ax6.grid(True, alpha=0.3)
    ax6.legend()

    plt.tight_layout()
    img_path = output_dir / 'global_metrics_dashboard.png'
    plt.savefig(img_path, dpi=150, bbox_inches='tight')
    plt.close()

    # Display the image in Jupyter notebook
    if IPYTHON_AVAILABLE:
        display(Image(filename=str(img_path)))


def plot_coordinator_metrics_dashboard(
    engine: SimulationEngine,
    df: pd.DataFrame,
    output_dir: Path,
    coordinator_index: int = 0,
    include_seasons: bool = True
) -> None:
    """
    Create a comprehensive per-coordinator metrics dashboard with key metrics tiled in a grid.

    Metrics shown:
    1. Stake Evolution & Activity Status (self, delegated, total, effective stake with active/inactive background)
    2. APR (Coordinator vs Delegator)
    3. Emissions Received per Epoch (by category)
    4. Fund Balances (Coordinator, Delegator, Crunch funds stacked)

    Args:
        engine: SimulationEngine instance
        df: DataFrame from run_and_extract_data()
        output_dir: Path to save plots
        coordinator_index: Which coordinator to display (default: 0)
        include_seasons: Whether to shade season periods in plots
    """
    coord_name = engine.coordinators[coordinator_index]['name']
    print(f"\n📊 Creating Metrics Dashboard for {coord_name}...")

    idx = coordinator_index

    # Helper function to add season shading
    def add_season_shading(ax):
        if include_seasons and hasattr(engine, 'seasons') and engine.seasons:
            for season in engine.seasons:
                ax.axvspan(season['start_epoch'], season['end_epoch'],
                          alpha=0.15, color='yellow', zorder=0)

    # Determine activity status (active when emissions > 0)
    is_active = (df[f'coord{idx}_coordinator_emissions'] > 0).astype(int)

    # Create 2x2 grid
    fig, ((ax1, ax2), (ax3, ax4)) = plt.subplots(2, 2, figsize=(16, 10))
    fig.suptitle(f'{coord_name} - Coordinator Metrics Dashboard', fontsize=16, fontweight='bold')

    # 1. Stake Metrics with Activity Status
    add_season_shading(ax1)

    # Add background shading for active/inactive periods
    inactive_periods = df['epoch'][is_active == 0]
    if len(inactive_periods) > 0:
        ax1.axvspan(df['epoch'].min(), df['epoch'].max(), alpha=0.1, color='#D62828', zorder=0, label='Inactive Period')
    for i, active in enumerate(is_active):
        if active == 1 and (i == 0 or is_active.iloc[i-1] == 0):
            # Start of active period
            start_epoch = df['epoch'].iloc[i]
            # Find end of active period
            end_idx = i
            while end_idx < len(is_active) - 1 and is_active.iloc[end_idx + 1] == 1:
                end_idx += 1
            end_epoch = df['epoch'].iloc[end_idx]
            ax1.axvspan(start_epoch, end_epoch, alpha=0.05, color='#06A77D', zorder=0)

    # Plot stake metrics
    ax1.plot(df['epoch'], df[f'coord{idx}_total_stake'], linewidth=2.5,
             label='Total Stake', color='#2E86AB', linestyle='-')
    ax1.plot(df['epoch'], df[f'coord{idx}_effective_stake'], linewidth=2.5,
             label='Effective Stake', color='#06A77D', linestyle='--')
    ax1.plot(df['epoch'], df[f'coord{idx}_self_stake'], linewidth=2,
             label='Self Stake', color='#F18F01', alpha=0.8)
    ax1.plot(df['epoch'], df[f'coord{idx}_other_stake'], linewidth=2,
             label='Delegated Stake', color='#A23B72', alpha=0.8)

    ax1.set_xlabel('Epoch')
    ax1.set_ylabel('Stake (CRNCH)')
    ax1.set_title('Stake Evolution & Activity Status')
    ax1.grid(True, alpha=0.3)
    ax1.legend(loc='best')

    # 2. APR Comparison
    add_season_shading(ax2)
    ax2.plot(df['epoch'], df[f'coord{idx}_coordinator_apr'], linewidth=2,
             label='Coordinator APR', color='#2E86AB')
    ax2.plot(df['epoch'], df[f'coord{idx}_delegator_apr'], linewidth=2,
             label='Delegator APR', color='#A23B72')
    ax2.set_xlabel('Epoch')
    ax2.set_ylabel('APR (%)')
    ax2.set_title('APR Over Time')
    ax2.grid(True, alpha=0.3)
    ax2.legend()

    # 3. Emissions Received (stacked area)
    add_season_shading(ax3)
    ax3.stackplot(df['epoch'],
                  df[f'coord{idx}_coordinator_emissions'],
                  df[f'coord{idx}_delegator_emissions'],
                  df[f'coord{idx}_crunch_emissions'],
                  labels=['Coordinator', 'Delegator', 'Crunch Fund'],
                  colors=['#2E86AB', '#A23B72', '#F18F01'],
                  alpha=0.7)
    ax3.set_xlabel('Epoch')
    ax3.set_ylabel('Emissions (CRNCH)')
    ax3.set_title('Emissions Received per Epoch (by Category)')
    ax3.grid(True, alpha=0.3)
    ax3.legend(loc='upper left')

    # 4. Fund Balances (stacked area showing all three funds)
    add_season_shading(ax4)
    ax4.fill_between(df['epoch'], 0, df[f'coord{idx}_fund_coordinator_balance'],
                     label='Coordinator Fund', alpha=0.6, color='#2E86AB')
    ax4.fill_between(df['epoch'],
                     df[f'coord{idx}_fund_coordinator_balance'],
                     df[f'coord{idx}_fund_coordinator_balance'] + df[f'coord{idx}_fund_delegator_balance'],
                     label='Delegator Fund', alpha=0.6, color='#A23B72')
    ax4.fill_between(df['epoch'],
                     df[f'coord{idx}_fund_coordinator_balance'] + df[f'coord{idx}_fund_delegator_balance'],
                     df[f'coord{idx}_fund_balance'],
                     label='Crunch Fund', alpha=0.6, color='#F18F01')
    ax4.set_xlabel('Epoch')
    ax4.set_ylabel('Fund Balance (CRNCH)')
    ax4.set_title('Fund Balances Over Time')
    ax4.grid(True, alpha=0.3)
    ax4.legend(loc='upper left')

    plt.tight_layout()
    img_path = output_dir / f'coordinator_{idx}_metrics_dashboard.png'
    plt.savefig(img_path, dpi=150, bbox_inches='tight')
    plt.close()

    # Display the image in Jupyter notebook
    if IPYTHON_AVAILABLE:
        display(Image(filename=str(img_path)))


def plot_all_coordinators_comparison_dashboard(
    engine: SimulationEngine,
    df: pd.DataFrame,
    output_dir: Path,
    include_seasons: bool = True,
    top_n: int = 10
) -> None:
    """
    Create a comparison dashboard showing the top N coordinators by stake.

    Creates a 3x2 grid with:
    Row 1: Effective Stake | Total Stake
    Row 2: Delegator APR | Coordinator APR
    Row 3: Total Funds | Emissions per Epoch

    Args:
        engine: SimulationEngine instance
        df: Simulation results DataFrame
        output_dir: Directory to save the dashboard image
        include_seasons: Whether to include season shading
        top_n: Number of top coordinators to display (default: 10)
    """
    # Color palette for coordinators
    colors = ['#2E86AB', '#A23B72', '#F18F01', '#06A77D', '#D62828',
              '#8B4513', '#4B0082', '#FF1493', '#32CD32', '#FF8C00']

    # Find top N coordinators by final total stake
    final_stakes = []
    for i in range(len(engine.coordinators)):
        final_stake = df[f'coord{i}_total_stake'].iloc[-1]
        final_stakes.append((i, final_stake))

    # Sort by stake (descending) and take top N
    top_coords = sorted(final_stakes, key=lambda x: x[1], reverse=True)[:top_n]
    top_indices = [idx for idx, _ in top_coords]

    print(f"\n📊 Creating Top {len(top_indices)} Coordinators Comparison Dashboard...")
    print(f"   Top coordinators by stake: {', '.join([engine.coordinators[i].get('name', f'Coordinator {i}') for i in top_indices])}")

    # Helper function to add season shading
    def add_season_shading(ax):
        if include_seasons and hasattr(engine, 'seasons') and engine.seasons:
            for season in engine.seasons:
                ax.axvspan(season['start_epoch'], season['end_epoch'],
                          alpha=0.15, color='yellow', zorder=0)

    # Create 3x2 grid
    fig, ((ax1, ax2), (ax3, ax4), (ax5, ax6)) = plt.subplots(3, 2, figsize=(16, 15))
    fig.suptitle(f'Top {len(top_indices)} Coordinators Comparison Dashboard', fontsize=16, fontweight='bold')

    # Row 1, Panel 1: Effective Stake Comparison
    add_season_shading(ax1)
    for idx, i in enumerate(top_indices):
        coord_name = engine.coordinators[i].get('name', f'Coordinator {i}')
        ax1.plot(df['epoch'], df[f'coord{i}_effective_stake'],
                linewidth=2, label=coord_name, color=colors[idx % len(colors)])
    ax1.set_xlabel('Epoch')
    ax1.set_ylabel('Effective Stake (CRNCH)')
    ax1.set_title('Effective Stake Comparison')
    ax1.grid(True, alpha=0.3)
    ax1.legend(loc='best', fontsize=8)

    # Row 1, Panel 2: Total Stake Comparison
    add_season_shading(ax2)
    for idx, i in enumerate(top_indices):
        coord_name = engine.coordinators[i].get('name', f'Coordinator {i}')
        ax2.plot(df['epoch'], df[f'coord{i}_total_stake'],
                linewidth=2, label=coord_name, color=colors[idx % len(colors)])
    ax2.set_xlabel('Epoch')
    ax2.set_ylabel('Total Stake (CRNCH)')
    ax2.set_title('Total Stake Comparison')
    ax2.grid(True, alpha=0.3)
    ax2.legend(loc='best', fontsize=8)

    # Row 2, Panel 3: Delegator APR Comparison
    add_season_shading(ax3)
    for idx, i in enumerate(top_indices):
        coord_name = engine.coordinators[i].get('name', f'Coordinator {i}')
        ax3.plot(df['epoch'], df[f'coord{i}_delegator_apr'],
                linewidth=2, label=coord_name, color=colors[idx % len(colors)])
    ax3.set_xlabel('Epoch')
    ax3.set_ylabel('Delegator APR (%)')
    ax3.set_title('Delegator APR Comparison')
    ax3.grid(True, alpha=0.3)
    ax3.legend(loc='best', fontsize=8)

    # Row 2, Panel 4: Coordinator APR Comparison
    add_season_shading(ax4)
    for idx, i in enumerate(top_indices):
        coord_name = engine.coordinators[i].get('name', f'Coordinator {i}')
        ax4.plot(df['epoch'], df[f'coord{i}_coordinator_apr'],
                linewidth=2, label=coord_name, color=colors[idx % len(colors)])
    ax4.set_xlabel('Epoch')
    ax4.set_ylabel('Coordinator APR (%)')
    ax4.set_title('Coordinator APR Comparison')
    ax4.grid(True, alpha=0.3)
    ax4.legend(loc='best', fontsize=8)

    # Row 3, Panel 5: Total Funds Comparison
    add_season_shading(ax5)
    for idx, i in enumerate(top_indices):
        coord_name = engine.coordinators[i].get('name', f'Coordinator {i}')
        ax5.plot(df['epoch'], df[f'coord{i}_fund_balance'],
                linewidth=2, label=coord_name, color=colors[idx % len(colors)])
    ax5.set_xlabel('Epoch')
    ax5.set_ylabel('Total Fund Balance (CRNCH)')
    ax5.set_title('Total Fund Balance Comparison')
    ax5.grid(True, alpha=0.3)
    ax5.legend(loc='best', fontsize=8)

    # Row 3, Panel 6: Emissions per Epoch Comparison
    add_season_shading(ax6)
    for idx, i in enumerate(top_indices):
        coord_name = engine.coordinators[i].get('name', f'Coordinator {i}')
        # Total emissions = coordinator emissions + delegator emissions + crunch emissions
        total_emissions = (df[f'coord{i}_coordinator_emissions'] +
                          df[f'coord{i}_delegator_emissions'] +
                          df[f'coord{i}_crunch_emissions'])
        ax6.plot(df['epoch'], total_emissions,
                linewidth=2, label=coord_name, color=colors[idx % len(colors)])
    ax6.set_xlabel('Epoch')
    ax6.set_ylabel('Total Emissions per Epoch (CRNCH)')
    ax6.set_title('Emissions per Epoch Comparison')
    ax6.grid(True, alpha=0.3)
    ax6.legend(loc='best', fontsize=8)

    plt.tight_layout()
    img_path = output_dir / 'all_coordinators_comparison_dashboard.png'
    plt.savefig(img_path, dpi=150, bbox_inches='tight')
    plt.close()

    # Display the image in Jupyter notebook
    if IPYTHON_AVAILABLE:
        display(Image(filename=str(img_path)))


def plot_standard_kpis(
    engine: SimulationEngine,
    df: pd.DataFrame,
    output_dir: Path,
    include_seasons: bool = True
) -> None:
    """
    Create all standard KPI plots for a scenario.

    This function creates:
    1. Global Metrics Dashboard (4-panel overview)
    2. Per-Coordinator Metrics Dashboards (4-panel per coordinator)
    3. Detailed Effective Stake Evolution (per coordinator)
    4. Detailed Fund Balances Over Time (per coordinator)

    Args:
        engine: SimulationEngine instance
        df: DataFrame from run_and_extract_data()
        output_dir: Path to save plots
        include_seasons: Whether to shade season periods in plots
    """
    print("=" * 70)
    print("GENERATING STANDARD KPI PLOTS")
    print("=" * 70)

    num_coordinators = len(engine.coordinators)

    # Helper function to add season shading
    def add_season_shading(ax):
        if include_seasons and hasattr(engine, 'seasons') and engine.seasons:
            for season in engine.seasons:
                ax.axvspan(season['start_epoch'], season['end_epoch'],
                          alpha=0.15, color='yellow', zorder=0)

    # 1. Global Metrics Dashboard (NEW)
    plot_global_metrics_dashboard(engine, df, output_dir, include_seasons)

    # 2. Per-Coordinator Metrics Dashboards (NEW)
    for i in range(num_coordinators):
        plot_coordinator_metrics_dashboard(engine, df, output_dir, i, include_seasons)

    # Plot 1: Effective Stake Evolution
    print("\n📈 Creating Effective Stake Evolution plot...")
    fig, axes = plt.subplots(num_coordinators, 1,
                             figsize=(14, 6 * num_coordinators),
                             squeeze=False)

    for i, coord in enumerate(engine.coordinators):
        ax = axes[i, 0]
        coord_name = coord['name']

        add_season_shading(ax)

        ax.plot(df['epoch'], df[f'coord{i}_total_stake'],
                label='Total Stake', linewidth=2)
        ax.plot(df['epoch'], df[f'coord{i}_effective_stake'],
                label='Effective Stake', linewidth=2, linestyle='--')
        ax.plot(df['epoch'], df[f'coord{i}_self_stake'],
                label='Self Stake', linewidth=1.5, alpha=0.7)
        ax.plot(df['epoch'], df[f'coord{i}_other_stake'],
                label='Delegated Stake', linewidth=1.5, alpha=0.7)

        ax.set_xlabel('Epoch')
        ax.set_ylabel('Stake (CRNCH)')
        ax.set_title(f'{coord_name} - Stake Evolution')
        ax.legend()
        ax.grid(True, alpha=0.3)

    plt.tight_layout()
    plt.close()

    # Plot 2: Fund Balances
    print("\n💰 Creating Fund Balances plot...")
    fig, axes = plt.subplots(num_coordinators, 1,
                             figsize=(14, 6 * num_coordinators),
                             squeeze=False)

    for i, coord in enumerate(engine.coordinators):
        ax = axes[i, 0]
        coord_name = coord['name']

        add_season_shading(ax)

        ax.fill_between(df['epoch'], 0, df[f'coord{i}_fund_coordinator_balance'],
                         label='Coordinator Fund', alpha=0.6)
        ax.fill_between(df['epoch'], df[f'coord{i}_fund_coordinator_balance'],
                         df[f'coord{i}_fund_coordinator_balance'] + df[f'coord{i}_fund_delegator_balance'],
                         label='Delegator Fund', alpha=0.6)
        ax.fill_between(df['epoch'],
                         df[f'coord{i}_fund_coordinator_balance'] + df[f'coord{i}_fund_delegator_balance'],
                         df[f'coord{i}_fund_balance'],
                         label='Crunch Fund', alpha=0.6)

        ax.set_xlabel('Epoch')
        ax.set_ylabel('Balance (CRNCH)')
        ax.set_title(f'{coord_name} - Fund Balances')
        ax.legend()
        ax.grid(True, alpha=0.3)

    plt.tight_layout()
    plt.close()

    # Plot 3: APR Comparison
    print("\n📊 Creating APR Comparison plot...")
    fig, ax = plt.subplots(figsize=(14, 6))

    add_season_shading(ax)

    for i, coord in enumerate(engine.coordinators):
        coord_name = coord['name']
        ax.plot(df['epoch'], df[f'coord{i}_delegator_apr'],
                label=f'{coord_name} - Staker APR', linewidth=2)

    ax.set_xlabel('Epoch')
    ax.set_ylabel('Staker APR (%)')
    ax.set_title('Staker APR Comparison Across Coordinators')
    ax.legend()
    ax.grid(True, alpha=0.3)

    plt.tight_layout()
    plt.close()

    # Plot 4: Global Emissions
    print("\n🌐 Creating Global Emissions plot...")
    fig, ax = plt.subplots(figsize=(14, 6))

    add_season_shading(ax)

    ax.plot(df['epoch'], df['total_emission'],
            label='Total Emissions', linewidth=2, color='#2E86AB')
    ax.fill_between(df['epoch'], 0, df['total_emission'],
                     alpha=0.3, color='#2E86AB')

    ax.set_xlabel('Epoch')
    ax.set_ylabel('Total Emissions (CRNCH)')
    ax.set_title('Global Emissions Over Time')
    ax.legend()
    ax.grid(True, alpha=0.3)

    plt.tight_layout()
    plt.close()

    print(f"\n✓ All standard KPI plots generated\n")


def create_kpi_summary_table(engine: SimulationEngine, df: pd.DataFrame) -> pd.DataFrame:
    """
    Create a summary table of key KPIs for each coordinator.

    Args:
        engine: SimulationEngine instance
        df: DataFrame from run_and_extract_data()

    Returns:
        DataFrame with KPI summary for each coordinator
    """
    summary_data = []

    for i, coord in enumerate(engine.coordinators):
        coord_name = coord['name']
        final_row = df.iloc[-1]

        # Emissions
        total_coordinator_emissions = df[f'coord{i}_coordinator_emissions'].sum()
        total_delegator_emissions = df[f'coord{i}_delegator_emissions'].sum()
        total_crunch_emissions = df[f'coord{i}_crunch_emissions'].sum()

        # Fund balances
        final_coordinator_fund = final_row[f'coord{i}_fund_coordinator_balance']
        final_delegator_fund = final_row[f'coord{i}_fund_delegator_balance']
        final_crunch_fund = final_row[f'coord{i}_fund_crunch_balance']

        # Stake
        final_total_stake = final_row[f'coord{i}_total_stake']
        final_effective_stake = final_row[f'coord{i}_effective_stake']

        # APR
        avg_coordinator_apr = df[f'coord{i}_coordinator_apr'].mean()
        avg_delegator_apr = df[f'coord{i}_delegator_apr'].mean()

        # Activity status - coordinator is active when they have positive emissions
        epochs_active = len(df[df[f'coord{i}_coordinator_emissions'] > 0])
        is_active = final_row[f'coord{i}_coordinator_emissions'] > 0

        summary_data.append({
            'Coordinator': coord_name,
            'Index': i,
            'Currently Active': 'Yes' if is_active else 'No',
            'Epochs Active': f"{epochs_active}/{len(df)}",
            'Total Emissions': total_coordinator_emissions + total_delegator_emissions + total_crunch_emissions,
            'Coordinator Emissions': total_coordinator_emissions,
            'Staker Emissions': total_delegator_emissions,
            'Crunch Emissions': total_crunch_emissions,
            'Final Total Stake': final_total_stake,
            'Final Effective Stake': final_effective_stake,
            'Coordinator Fund': final_coordinator_fund,
            'Delegator Fund': final_delegator_fund,
            'Crunch Fund': final_crunch_fund,
            'Avg Coordinator APR (%)': avg_coordinator_apr,
            'Avg Staker APR (%)': avg_delegator_apr
        })

    return pd.DataFrame(summary_data)


def print_global_metrics(engine: SimulationEngine, df: pd.DataFrame) -> None:
    """
    Print global metrics across all coordinators.

    Args:
        engine: SimulationEngine instance
        df: DataFrame from run_and_extract_data()
    """
    print("=" * 70)
    print("GLOBAL METRICS")
    print("=" * 70)

    # Calculate global totals
    num_coords = len(engine.coordinators)

    # Total stake across all coordinators (final epoch)
    final_row = df.iloc[-1]
    global_total_stake = sum(final_row[f'coord{i}_total_stake'] for i in range(num_coords))
    global_effective_stake = sum(final_row[f'coord{i}_effective_stake'] for i in range(num_coords))

    # Global emissions (sum across all epochs)
    total_global_emissions = df['total_emission'].sum()
    avg_epoch_emissions = df['total_emission'].mean()

    # Global APR (weighted average by stake)
    # Calculate weighted average APR across all active coordinators
    final_coordinator_aprs = []
    final_delegator_aprs = []
    for i in range(num_coords):
        coord_stake = final_row[f'coord{i}_total_stake']
        if coord_stake > 0:
            final_coordinator_aprs.append((final_row[f'coord{i}_coordinator_apr'], final_row[f'coord{i}_self_stake']))
            final_delegator_aprs.append((final_row[f'coord{i}_delegator_apr'], final_row[f'coord{i}_other_stake']))

    # Weighted average coordinator APR
    if final_coordinator_aprs:
        total_self_stake = sum(stake for _, stake in final_coordinator_aprs)
        global_coordinator_apr = sum(apr * stake for apr, stake in final_coordinator_aprs) / total_self_stake if total_self_stake > 0 else 0
    else:
        global_coordinator_apr = 0

    # Weighted average delegator APR
    if final_delegator_aprs:
        total_other_stake = sum(stake for _, stake in final_delegator_aprs)
        global_delegator_apr = sum(apr * stake for apr, stake in final_delegator_aprs) / total_other_stake if total_other_stake > 0 else 0
    else:
        global_delegator_apr = 0

    print(f"\nTotal Stake (Final Epoch): {global_total_stake:,.0f} CRNCH")
    print(f"Total Effective Stake (Final Epoch): {global_effective_stake:,.0f} CRNCH")
    print(f"\nTotal Emissions (All Epochs): {total_global_emissions:,.0f} CRNCH")
    print(f"Average Emission per Epoch: {avg_epoch_emissions:,.0f} CRNCH")
    print(f"\nGlobal Weighted APR (Final Epoch):")
    print(f"  Coordinator APR: {global_coordinator_apr:.2f}%")
    print(f"  Delegator APR: {global_delegator_apr:.2f}%")
    print()


def print_checkpoint_drain_analysis(engine: SimulationEngine, df: pd.DataFrame) -> None:
    """
    Analyze and print checkpoint drain statistics.

    Note: The protocol drains 10% of fund balances per epoch when checkpoints are created.
    This is by design (EPOCH_DRAIN_RATE constant in the Rust implementation).

    Args:
        engine: SimulationEngine instance
        df: DataFrame from run_and_extract_data()
    """
    print("=" * 70)
    print("CHECKPOINT DRAIN ANALYSIS")
    print("=" * 70)
    print("\nNote: Checkpoints drain 10% of available fund balances per epoch")
    print("(coordinator fund, delegator fund, and crunch fund).")
    print("This is intentional protocol design for gradual, sustainable distribution.\n")

    num_coords = len(engine.coordinators)

    for i in range(num_coords):
        coord_name = engine.coordinators[i]['name']

        # Find epochs with checkpoint activity (crunch emissions > 0)
        checkpoint_epochs = df[df[f'coord{i}_crunch_emissions'] > 0]

        if len(checkpoint_epochs) == 0:
            print(f"\n{coord_name}: No checkpoints created")
            continue

        print(f"\n{coord_name}:")
        print(f"  Total checkpoints: {len(checkpoint_epochs)}")
        print(f"  First checkpoint: Epoch {int(checkpoint_epochs.iloc[0]['epoch'])}")
        print(f"  Last checkpoint: Epoch {int(checkpoint_epochs.iloc[-1]['epoch'])}")

        # Total amounts drained
        total_crunch_drained = checkpoint_epochs[f'coord{i}_crunch_emissions'].sum()
        print(f"  Total crunch fund drained: {total_crunch_drained:,.0f} CRNCH")
        print(f"  Average per checkpoint: {total_crunch_drained / len(checkpoint_epochs):,.0f} CRNCH")
        print(f"  Min checkpoint drain: {checkpoint_epochs[f'coord{i}_crunch_emissions'].min():,.0f} CRNCH")
        print(f"  Max checkpoint drain: {checkpoint_epochs[f'coord{i}_crunch_emissions'].max():,.0f} CRNCH")

    print()
