# CrunchDAO Tokenomics Modeling

Python bindings and simulation tools for the CrunchDAO Coordinator Pool tokenomics system, enabling accurate modeling and scenario analysis in Jupyter notebooks.

---

## 📚 Documentation (Read These First!)

**Before working on tokenomics, emissions, or financial calculations, consult:**

### Core References

1. **[Mathematical Formulas](docs/mathematical_formulas.md)** ⭐ **ESSENTIAL**
   - All formulas with Python & Rust implementations
   - Use this for: Implementing calculations, verifying correctness
   - Includes: APR formulas, emission distribution, fund reconciliation
   - Common pitfalls section (APR double-division bug, etc.)

2. **[Edge Cases](docs/edge_cases.md)** ⭐ **ESSENTIAL**
   - 42+ edge cases with expected behavior
   - Use this for: Testing, debugging, unusual scenarios
   - Shows test status: ✓ verified, ⚠️ needs test, ❓ unclear
   - Prioritized testing checklist

3. **[Crunch Tokenomics Design](docs/Crunch%20Tokenomics%20Design.md)** ⭐ **ESSENTIAL**
   - Complete protocol specification (source of truth)
   - Use this for: Understanding design rationale
   - Includes: Flywheels, attack vectors, user stories

4. **[Audit Infrastructure](docs/AUDIT_INFRASTRUCTURE_IMPROVEMENTS.md)**
   - Testing strategy and verification tools
   - Use this for: Building tests, setting up CI/CD
   - Quick wins and implementation roadmap

5. **[Audit Findings](AUDIT_FINDINGS.md)**
   - Areas requiring investigation
   - Use this for: Auditing tokenomics calculations

### When to Consult Documentation

| Situation | Reference |
|-----------|-----------|
| Implementing a formula | `docs/mathematical_formulas.md` Section matching calculation |
| APR seems wrong | `docs/mathematical_formulas.md` Section 10 (Common Pitfalls) |
| Hit an edge case | `docs/edge_cases.md` - Check expected behavior |
| Writing tests | `docs/edge_cases.md` - See what needs testing |
| Emissions don't match stake | `docs/mathematical_formulas.md` - Check effective stake formula |
| Fund balance doesn't reconcile | `docs/mathematical_formulas.md` Section 5 |
| Understanding "why" | `docs/Crunch Tokenomics Design.md` |

---

## Features

- **Rust-backed Core**: High-performance tokenomics calculations via Python bindings
- **Flexible Simulations**: YAML-based scenario configuration with Python strategy classes
- **Dynamic Plotting**: Automatic visualization for any number of coordinators
- **Strategy Framework**: Built-in coordinator and staker strategies (lazy, aggressive, diversified, etc.)
- **Time-based Emissions**: 52-week expiration tracking with FIFO spending
- **Season Support**: Variable emission rates across different time periods
- **Modern Tooling**: UV-based workflow for fast, reproducible builds

## Prerequisites

- **Rust**: Required for building the Python bindings from source
- **UV**: Fast Python package manager (recommended)

> **Note:** This is a **source distribution**. The Rust extension is compiled locally when you run `uv sync`. Pre-built binary wheels are not currently distributed (see [Distribution Options](#distribution-options) below).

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

## Interactive Notebooks

Explore the tokenomics through interactive Jupyter notebooks:

- **`emission_checkpoints_demo.ipynb`**: Test emission checkpoint functionality with visualization and analysis
- **`strategy_simulation_example.ipynb`**: Compare different coordinator and staker strategies
- **`coordinator_plotting_example.ipynb`**: Learn the plotting and visualization tools
- **`real_season_analysis.ipynb`**: Analyze season-based emission schedules

Start Jupyter Lab and open any notebook:
```bash
uv run jupyter lab
```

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

### Alternative: Traditional pip

```bash
# Create and activate virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Install dependencies (includes maturin for Rust build)
pip install -e ".[dev]"
```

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

### With UV (No Activation Needed)

UV automatically manages the virtual environment:

```bash
# Run Python scripts directly
uv run python run_simple_scenario.py

# Run Jupyter Lab
uv run jupyter lab

# Run any Python command
uv run python -c "import crunch_modeling; print('✓ Works!')"

# Run tests
uv run pytest tests/
```

### With Activated Virtual Environment

```bash
# Activate the environment first
source .venv/bin/activate

# Then run commands normally
python run_simple_scenario.py
jupyter lab
```

## API Reference

### `crunch_modeling` (Rust Extension)

#### CoordinatorPool

Main class for modeling coordinator pools with staking and emissions.

**Methods:**
- `add_coordinator(pubkey: str) -> int`: Add a coordinator, returns index
- `set_emission_config(index: int, config: CoordinatorEmissionConfig)`: Configure emissions split
- `add_delegation(coordinator_pubkey: str, delegator_pubkey: str, amount: int)`: Add stake
- `advance_epoch(...)`: Progress to next epoch with emissions distribution
- `get_delegation_state(index: int) -> DelegationState`: Get delegation info
- `get_self_delegation_state(index: int) -> DelegationState`: Get self-stake info
- `calculate_coordinator_effective_stake(index: int, max_stake: int) -> int`: Calculate effective stake
- `get_fund_budget(index: int) -> FundBudget`: Get coordinator's fund budget

#### FundBudget

Tracks emissions and spending with 52-week expiration using FIFO accounting.

**Properties:**
- `crunch_balance: int`: Current balance for crunch rewards
- `coordinator_balance: int`: Current balance for coordinator rewards
- `delegator_balance: int`: Current balance for delegator rewards
- `num_events: int`: Number of emission events

**Methods:**
- `add_emissions(epoch, crunch, coordinator, delegator)`: Add new emissions
- `deduct_crunch_balance(amount)`: Spend from crunch balance (FIFO)
- `deduct_coordinator_balance(amount)`: Spend from coordinator balance (FIFO)
- `deduct_delegator_balance(amount)`: Spend from delegator balance (FIFO)
- `expire_old_emissions() -> int`: Remove emissions older than 52 weeks, returns total amount expired
- `total_balance() -> int`: Sum of all three balances
- `get_event(index: int) -> FundBudgetEvent`: Get specific emission event

#### Utility Functions

- `pct_to_frac64(percentage: float) -> int`: Convert percentage to fixed-point (Frac64)
- `frac64_to_pct(frac64: int) -> float`: Convert fixed-point (Frac64) to percentage

### `crunch_sim` (Python Package)

#### SimulationEngine

High-level simulation orchestration from YAML configurations.

```python
from crunch_sim import SimulationEngine

engine = SimulationEngine(config_path='scenarios/simple_scenario.yaml')
engine.setup()
df = engine.run()  # Returns pandas DataFrame with results
```

**Methods:**
- `setup()`: Initialize coordinators and stakers from config
- `run(callbacks: dict) -> DataFrame`: Run simulation, returns results
- `get_summary() -> str`: Get text summary of configuration

#### Plotting Functions

```python
from crunch_sim import (
    plot_simulation_results,      # Main 6-panel dashboard
    plot_stake_composition,        # Stacked area charts
    plot_comparative_metrics,      # Comparative analysis
    print_summary_stats,           # Print statistics table
)
```

All plotting functions automatically detect the number of coordinators and create appropriate visualizations.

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
expired_amount = budget.expire_old_emissions()
print(f"Expired amount: {expired_amount:,}")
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

## Development Workflow

### Making Changes to Rust Code

After modifying `src/lib.rs`:

```bash
# Rebuild just the Rust extension
uv sync --reinstall-package crunch-modeling
```

### Adding Dependencies

```bash
# Edit pyproject.toml, then sync
uv sync

# Or add and sync in one command
uv add package-name
uv add --dev pytest-cov  # Add to dev dependencies
```

### Running Tests

```bash
# Python tests
uv run pytest tests/

# Rust tests (from project root)
cd ../programs/coordinator-pool
cargo test --lib state::fund_budget::tests
```

### Updating All Dependencies

```bash
# Update to latest compatible versions
uv sync --upgrade
```

## Troubleshooting

### Import error: No module named 'crunch_modeling'

```bash
# Rebuild the Rust package
uv sync --reinstall-package crunch-modeling
```

### Build error: Rust compiler not found

```bash
# Install Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env

# Verify installation
rustc --version
```

### UV command not found

```bash
# Install UV
curl -LsSf https://astral.sh/uv/install.sh | sh

# Add to PATH (usually automatic, but if not:)
export PATH="$HOME/.local/bin:$PATH"
```

### Import error: No module named 'crunch_sim'

```bash
# Make sure you're in the modeling/ directory
cd modeling

# Reinstall in development mode
uv sync --extra dev
```

### Jupyter kernel dies

- Check for Rust compilation errors in the build output
- Rebuild with: `uv sync --reinstall-package crunch-modeling`
- Verify Rust code compiles: `cd src && cargo check`

### Stale dependencies

```bash
# Remove lock file and regenerate
rm uv.lock
uv sync --extra dev
```

### Tests failing

```bash
# Run tests with verbose output
uv run pytest tests/ -v

# Run specific test file
uv run pytest tests/test_fund_budget.py -v
```

## Performance Tips

1. **Large Simulations**: For 1000+ epochs, consider:
   - Reducing plot resolution (`dpi=100` instead of `dpi=150`)
   - Using Rust's release mode (already default with `uv sync`)
   - Limiting data collection frequency

2. **Memory Usage**: The simulation stores all epoch data in memory
   - For very long simulations, consider periodic checkpoints
   - Save intermediate results to CSV

3. **Plotting**: Auto-detecting coordinators works for any number
   - 1-5 coordinators: Works great
   - 10+ coordinators: Consider subset visualizations

## Documentation

- **`README_PLOTTING.md`**: Comprehensive plotting utilities guide
- **`DISTRIBUTION.md`**: Guide for building and distributing wheels (PyPI, GitHub releases, etc.)
- **`UV_MIGRATION.md`**: Migration guide from old setup to UV
- **`STRUCTURE_CHANGES.md`**: Package reorganization details
- **`notebooks/`**: Interactive examples and tutorials
- **`scenarios/`**: Example scenario configurations

## Use Cases

1. **Emission Schedule Modeling**: Test different emission rates and schedules
2. **Staking Strategy Analysis**: Compare coordinator strategies
3. **Delegation Dynamics**: Understand how stakers choose coordinators
4. **Season Planning**: Model seasonal emission changes
5. **Long-term Projections**: 5-year+ tokenomics simulations
6. **Parameter Tuning**: Optimize min stakes, percentages, caps

## Distribution Options

This package is currently set up as a **source distribution**, meaning users build the Rust extension locally. For easier distribution, consider these options:

### Option 1: Publish to PyPI (Recommended for Public Use)

```bash
# Build wheels for multiple platforms using CI/CD
uv run maturin build --release

# Or use GitHub Actions with maturin-action to build for all platforms
# Then publish to PyPI with: maturin publish
```

Benefits:
- Users can `pip install crunch-modeling` (no Rust needed)
- Automatic platform detection
- Wheels for Linux, macOS, Windows

### Option 2: GitHub Releases with Pre-built Wheels

Build wheels locally and attach to releases:

```bash
# Build wheel for your platform
uv run maturin build --release

# Wheel saved to: target/wheels/crunch_modeling-*.whl
# Attach to GitHub release
```

Users can then install from the release:
```bash
pip install https://github.com/crunchdao/protocol/releases/download/v0.1.0/crunch_modeling-*.whl
```

### Option 3: Keep Source Distribution (Current)

Best for:
- Internal team use
- Active development
- Users comfortable with Rust

Requirements:
- Users must have Rust installed
- Build happens on `uv sync`
- Platform-specific builds

## Contributing

When adding new features:

1. **Rust changes**: Update `src/lib.rs`, rebuild with `uv sync --reinstall-package crunch-modeling`
2. **Python changes**: Edit files in `crunch_sim/`, automatically picked up
3. **New strategies**: Add to `crunch_sim/strategies/`, register in `__init__.py`
4. **Tests**: Add to `tests/`, run with `uv run pytest`
5. **Building wheels**: Use `uv run maturin build --release` to create distributable wheels

## License

Same as the main CrunchDAO Protocol repository.

---

## Quick Reference

```bash
# Setup
uv sync --extra dev

# Run example
uv run python run_simple_scenario.py

# Jupyter
uv run jupyter lab

# Rebuild Rust
uv sync --reinstall-package crunch-modeling

# Update deps
uv sync --upgrade

# Tests
uv run pytest tests/ -v
```
