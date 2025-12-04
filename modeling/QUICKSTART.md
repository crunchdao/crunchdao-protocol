# Quick Start Guide

Get up and running with CrunchDAO tokenomics modeling in 5 minutes.

## Prerequisites

- Python 3.8+ installed
- Rust toolchain installed (for building the package)

## Installation

### Step 1: Run the setup script

```bash
cd modeling
./setup.sh
```

This will:
- Check for Python and Rust
- Create a virtual environment (`.venv`)
- Install maturin (Python package builder)
- Build and install the `crunch_modeling` package
- Install Jupyter and dependencies

### Step 2: Activate the virtual environment

**Important**: You need to activate the virtual environment before using the package.

```bash
source .venv/bin/activate
```

Or use the helper script:
```bash
source activate.sh
```

You'll see `(.venv)` in your terminal prompt when activated.

### Step 3: Test the installation

```bash
python test_installation.py
```

You should see:
```
✓ Import successful
✓ Created budget: FundBudget(...)
✓ Add emissions works
✓ Deduct balance works
✓ Event tracking works
✓ Expiration logic works
✅ All tests passed!
```

## Your First Simulation

Create a file `my_first_sim.py`:

```python
from crunch_modeling import FundBudget

# Create a budget
budget = FundBudget()

# Simulate 52 weeks
for week in range(52):
    budget.add_emissions(
        epoch=week,
        crunch_emission=1_000_000,
        coordinator_emission=500_000,
        delegator_emission=1_500_000
    )

    # Spend 80% of crunch emissions
    if week % 2 == 0:
        budget.deduct_crunch_balance(800_000)

# Check final state
print(f"Week {budget.current_epoch()}")
print(f"Crunch balance: {budget.crunch_balance:,}")
print(f"Total balance: {budget.total_balance():,}")
```

Run it:
```bash
python3 my_first_sim.py
```

## Open the Example Notebook

### Install Jupyter

```bash
pip3 install jupyter matplotlib pandas numpy
```

### Launch the notebook

```bash
cd notebooks
jupyter notebook tokenomics_simulation.ipynb
```

This will open a comprehensive example with:
- 100-week simulation
- Visualization of balances
- Different spending scenarios
- Expiration analysis

## Common Commands

**Always activate the virtual environment first:**
```bash
source .venv/bin/activate
```

### Rebuild after changing Rust code

```bash
cd modeling
source .venv/bin/activate
maturin develop --release
```

### Update dependencies

```bash
source .venv/bin/activate
pip install -U maturin
```

### Test in Python REPL

```bash
source .venv/bin/activate
python
>>> from crunch_modeling import FundBudget
>>> budget = FundBudget()
>>> budget.add_emissions(1, 1_000_000, 500_000, 1_500_000)
>>> budget.total_balance()
3000000
>>> budget
FundBudget(crunch=1000000, coordinator=500000, delegator=1500000, events=1)
>>> exit()
```

### Deactivate virtual environment

When you're done:
```bash
deactivate
```

## Troubleshooting

**"No module named 'crunch_modeling'"**
- Run `./setup.sh` again
- Make sure you're using the same Python that maturin installed to

**"maturin: command not found"**
- Install: `pip3 install maturin`
- Or use the setup script: `./setup.sh`

**Build errors**
- Make sure Rust is installed: `rustc --version`
- Update Rust: `rustup update`
- Clean and rebuild: `cargo clean && maturin develop --release`

## Next Steps

- Read the full [README.md](README.md) for API reference
- Explore [notebooks/tokenomics_simulation.ipynb](notebooks/tokenomics_simulation.ipynb)
- Create your own scenarios and models
- Integrate with on-chain data for real-time analysis

## Getting Help

If you encounter issues:
1. Check the [README.md](README.md) troubleshooting section
2. Verify Rust and Python versions
3. Try a clean rebuild: `cargo clean && ./setup.sh`
4. Check the main CrunchDAO Protocol issues

Happy modeling! 🚀
