# CrunchDAO Tokenomics Modeling

Python bindings and simulation tools for the CrunchDAO Coordinator Pool tokenomics system, enabling accurate modeling and scenario analysis in Jupyter notebooks.


## Prerequisites

- **Rust**: Required for building the Python bindings from source
- **UV**: Fast Python package manager (recommended)


### Install Prerequisites

```bash
# Install Rust (required for building from source)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Install UV (recommended package manager)
curl -LsSf https://astral.sh/uv/install.sh | sh
```

## Quick Start

From the `modeling/` directory:

```bash
# 1. Install all dependencies (one command does everything)
uv sync --extra dev

# 2. Run an example simulation
uv run python run_simple_scenario.py

# 3. Start Jupyter Lab to explore notebooks
uv run jupyter lab
```

That's it! UV handles environment creation, dependency installation, and Rust compilation automatically.

## Installation

### With UV (Recommended)

```bash
# Install all dependencies (creates venv, installs deps, builds Rust extension)
uv sync --extra dev
```

The `uv sync` command:
- Creates a virtual environment (`.venv/`) if it doesn't exist
- Installs all dependencies from `pyproject.toml`
- Builds and installs the `crunch_modeling` Rust extension
- Creates a lock file (`uv.lock`) for reproducibility


## Project Structure

```
modeling/
├── src/
│   └── lib.rs              # Rust Python bindings (crunch_modeling)
├── crunch_sim/             # Python simulation package
│   ├── __init__.py         # Package exports
│   ├── engine.py           # Simulation engine
│   ├── plotting_utils.py   # Plotting utilities
│   └── strategies/         # Strategy implementations
│       ├── __init__.py
│       ├── base.py         # Base classes
│       ├── coordinator.py  # Coordinator strategies
│       └── staker.py       # Staker strategies
├── scenarios/              # YAML scenario configs
│   └── simple_scenario.yaml
├── notebooks/              # Jupyter notebooks
│   └── *.ipynb
├── run_simple_scenario.py  # Example runner script
├── pyproject.toml          # Package configuration
└── uv.lock                 # Dependency lock file
```

### Two Python Packages

1. **`crunch_modeling`**: Rust extension (built from `src/lib.rs`)
   - Core tokenomics calculations
   - `CoordinatorPool`, `FundBudget`, `DelegationState`
   - High-performance, memory-safe computations

2. **`crunch_sim`**: Pure Python package (from `crunch_sim/`)
   - Simulation engine and orchestration
   - Plotting and visualization utilities
   - Strategy framework for coordinators and stakers

## Running Scripts and Notebooks


## Examples

### 1. Basic Rust API Usage

```python
import crunch_modeling

# Create a fund budget
budget = crunch_modeling.FundBudget()

# Add weekly emissions
budget.add_emissions(
    epoch=1,
    crunch_emission=1_000_000,
    coordinator_emission=500_000,
    delegator_emission=1_500_000
)

# Simulate spending
budget.deduct_crunch_balance(800_000)

# Check balances
print(f"Crunch balance: {budget.crunch_balance:,}")
print(f"Total balance: {budget.total_balance():,}")

# After 52 weeks, expire old emissions
budget.expire_old_emissions()
```

### 2. Multi-Coordinator Simulation

```python
from crunch_sim import SimulationEngine, plot_simulation_results, print_summary_stats

# Load scenario from YAML
engine = SimulationEngine(config_path='scenarios/simple_scenario.yaml')
engine.setup()
print(engine.get_summary())

# Run simulation
df = engine.run()

# Get coordinator names
coordinator_names = [coord['name'] for coord in engine.coordinators]

# Print statistics
print_summary_stats(df, coordinator_names)

# Create comprehensive plots
plot_simulation_results(df, coordinator_names)
```

### 3. Running Pre-built Scenarios

```bash
# Run the simple 3-coordinator scenario
uv run python run_simple_scenario.py

# Outputs:
# - Console: Summary statistics for all coordinators
# - Files: Three detailed plots saved to plots/
#   * simple_scenario_dashboard.png (6-panel overview)
#   * simple_scenario_composition.png (stake breakdown)
#   * simple_scenario_metrics.png (comparative analysis)
```

### 4. Using Jupyter Notebooks

```bash
# Start Jupyter Lab
uv run jupyter lab

# Open and explore:
# - notebooks/strategy_simulation_example.ipynb
```

## Scenario Configuration

Create YAML files to define simulation scenarios with multiple coordinators and staker groups:

```yaml
protocol:
  total_epochs: 364           # 364 epochs
  epochs_per_week: 1          # 1 epoch per week = 52 weeks

  emissions:
    base_emission_per_epoch: 1_000_000
    max_effective_stake: 100_000_000
    coordinator_fund_percentage: 90    # % of emissions to coordinators
    staker_fund_percentage: 50         # % of emissions to stakers

  coordinator_parameters:
    min_activation_selfstake: 10_000
    min_active_stake: 10_000

coordinators:
  - name: "Coordinator 1"
    pubkey: "CRD11111111111111111111111111111111111111111"
    emission_config:
      coordinator_percentage: 50       # Of their share
      staker_percentage: 40
      crunch_fund_percentage: 10
    strategy:
      class: "StaticConfig"            # Strategy from strategies.coordinator
      params:
        initial_self_stake: 100_000
        start_epoch: 2

  - name: "Coordinator 2"
    pubkey: "CRD22222222222222222222222222222222222222222"
    emission_config:
      coordinator_percentage: 30
      staker_percentage: 60
      crunch_fund_percentage: 10
    strategy:
      class: "StaticConfig"
      params:
        initial_self_stake: 150_000
        start_epoch: 4

staker_groups:
  - name: "stakers_coord0"
    count: 5                           # 5 identical stakers
    strategy:
      class: "LazyStaker"              # Strategy from strategies.staker
      params:
        stake_amount: 100_000
        coordinator_index: 0           # Delegate to coordinator 0
        start_epoch: 7

  - name: "stakers_coord1"
    count: 5
    strategy:
      class: "LazyStaker"
      params:
        stake_amount: 100_000
        coordinator_index: 1

# Optional: Seasons with variable emissions
seasons:
  - name: "growth"
    start_epoch: 0
    end_epoch: 119
    emission_multiplier: 1.5           # 50% higher emissions

  - name: "steady"
    start_epoch: 120
    end_epoch: 269
    emission_multiplier: 1.0

# Optional: Custom callbacks at specific epochs
checkpoints:
  - epoch: 91
    callback: "quarter_review"
```

## Available Strategies

### Coordinator Strategies (`crunch_sim.strategies.coordinator`)

- **StaticConfig**: Fixed self-stake amount, no changes
- **AggressiveGrowth**: Reinvests earnings to grow stake
- **Conservative**: Minimal self-stake, focuses on delegation
- **MarketTimer**: Adjusts stake based on market conditions

### Staker Strategies (`crunch_sim.strategies.staker`)

- **LazyStaker**: Stakes once, never changes
- **Whale**: Large staker, occasionally rebalances
- **FollowTheLeader**: Follows coordinator with best performance
- **Diversified**: Spreads stake across multiple coordinators
- **GradualBuilder**: Builds stake gradually over time

You can create custom strategies by extending `CoordinatorStrategy` or `StakerStrategy` base classes.
