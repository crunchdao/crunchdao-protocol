# CrunchDAO Tokenomics Modeling

Python bindings for the CrunchDAO Coordinator Pool tokenomics logic, enabling accurate modeling and simulation in Jupyter notebooks.

## Features

- **Exact on-chain logic**: Uses the same Rust code that runs on Solana
- **52-week rolling emissions**: Model expiring emissions with spending tracking
- **FIFO spending**: Accurately simulates how funds are consumed
- **Python-friendly**: Use with pandas, matplotlib, numpy for analysis

## Installation

### Prerequisites

```bash
# Install Rust (if not already installed)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Install maturin (Python package builder for Rust)
pip install maturin
```

### Build and Install

From the `modeling/` directory:

```bash
# Create and activate virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Install maturin
pip install maturin

# Development installation (editable, recommended)
maturin develop --release

# Install Jupyter and dependencies
pip install jupyter pandas matplotlib numpy
```

**Or use the automated setup script:**

```bash
./setup.sh
source .venv/bin/activate
```

### Production Build (alternative)

```bash
maturin build --release
pip install target/wheels/crunch_modeling-*.whl
```

## Quick Start

```python
from crunch_modeling import FundBudget

# Create a new budget
budget = FundBudget()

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
print(f"Crunch balance: {budget.crunch_balance}")
print(f"Total balance: {budget.total_balance()}")

# After 52 weeks, expire old emissions
budget.expire_old_emissions()
```

## Example Notebooks

See `notebooks/` directory for examples:
- `tokenomics_simulation.ipynb` - Basic 100-week simulation
- `expiring_emissions.ipynb` - Explore expiration mechanics
- `spending_patterns.ipynb` - Analyze different spending scenarios

## API Reference

### FundBudget

The main class for tracking emissions and spending.

**Properties:**
- `crunch_balance` (int): Current balance for crunch rewards
- `coordinator_balance` (int): Current balance for coordinator rewards
- `delegator_balance` (int): Current balance for delegator rewards
- `num_events` (int): Total number of emission events

**Methods:**
- `add_emissions(epoch, crunch, coordinator, delegator)`: Add new emissions
- `deduct_crunch_balance(amount)`: Spend from crunch balance (FIFO)
- `deduct_coordinator_balance(amount)`: Spend from coordinator balance (FIFO)
- `deduct_delegator_balance(amount)`: Spend from delegator balance (FIFO)
- `expire_old_emissions()`: Remove emissions older than 52 weeks (only unspent portions)
- `get_event(event_num)`: Get a specific emission event
- `total_balance()`: Sum of all three balances
- `current_epoch()`: Most recent epoch number

### FundBudgetEvent

Represents a single emission event.

**Properties:**
- `epoch` (int): Epoch number
- `crunch_emission` (int): Original crunch emission
- `coordinator_emission` (int): Original coordinator emission
- `delegator_emission` (int): Original delegator emission
- `crunch_spent` (int): Amount spent from crunch
- `coordinator_spent` (int): Amount spent from coordinator
- `delegator_spent` (int): Amount spent from delegator

**Methods:**
- `crunch_unspent()`: Remaining unspent crunch emissions
- `coordinator_unspent()`: Remaining unspent coordinator emissions
- `delegator_unspent()`: Remaining unspent delegator emissions
- `total_emission()`: Total emissions (all categories)
- `total_unspent()`: Total unspent (all categories)
- `is_empty()`: Check if event has no emissions

## Development

### Running Tests

```bash
# Rust tests (in programs/coordinator-pool)
cargo test --package coordinator-pool --lib state::fund_budget::tests

# Python tests (TODO: add pytest)
pytest tests/
```

### Rebuilding

After making changes to the Rust code:

```bash
maturin develop  # Rebuilds and reinstalls
```

## Use Cases

1. **Emission Schedule Modeling**: Test different emission rates and schedules
2. **Spending Analysis**: Understand how spending patterns affect available balances
3. **Expiration Impact**: Visualize how 52-week expiration affects token supply
4. **Scenario Planning**: Compare different tokenomics configurations
5. **Dashboard Creation**: Build real-time monitoring dashboards

## Example: Multi-Year Simulation

```python
import pandas as pd
import matplotlib.pyplot as plt
from crunch_modeling import FundBudget

budget = FundBudget()
history = []

for week in range(260):  # 5 years
    budget.expire_old_emissions()
    budget.add_emissions(week, 1_000_000, 500_000, 1_500_000)

    # Simulate variable spending
    if week % 4 == 0:
        budget.deduct_crunch_balance(800_000)

    history.append({
        'week': week,
        'crunch': budget.crunch_balance,
        'coordinator': budget.coordinator_balance,
        'delegator': budget.delegator_balance,
        'total': budget.total_balance()
    })

df = pd.DataFrame(history)
df.plot(x='week', y=['crunch', 'coordinator', 'delegator'],
        figsize=(14, 6), title='5-Year Tokenomics Simulation')
plt.show()
```

## Troubleshooting

**Import error: No module named 'crunch_modeling'**
- Make sure you ran `maturin develop` from the `modeling/` directory
- Check Python environment: `which python`

**Build error: Rust compiler not found**
- Install Rust: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
- Restart terminal after installation

**Jupyter kernel dies**
- Rebuild with `maturin develop`
- Check for panic errors in Rust code

## License

Same as the main CrunchDAO Protocol repository.
