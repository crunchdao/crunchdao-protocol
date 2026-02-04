# CrunchDAO CLI Python Extensions

Python extensions for the CrunchDAO Protocol CLI. These extensions provide additional functionality for tokenomics simulation, protocol analytics, and model management.

## Installation

```bash
pip install crunch-cli
```

This installs the following CLI extensions that integrate with the main `crunch` CLI:
- `crunch simulate` - Run tokenomics simulations
- `crunch analyze` - Analyze protocol data
- `crunch model` - Model management utilities

## Usage with the Main CLI

The extensions are automatically discovered by the main `crunch` CLI (installed via npm):

```bash
# Install the main CLI
npm install -g @crunchdao/cli

# Install Python extensions
pip install crunch-cli

# Now you can use:
crunch simulate run scenarios/baseline.yaml
crunch analyze emissions --weeks 52
crunch model validate my_model.pkl
```

## Extensions

### Simulate

Run tokenomics simulations to analyze emission schedules, staking dynamics, and protocol economics.

```bash
# Run a simulation from a scenario file
crunch simulate run scenarios/baseline.yaml --weeks 104

# List available scenarios
crunch simulate list

# Validate a scenario file
crunch simulate validate scenarios/my_scenario.yaml
```

### Analyze

Analyze on-chain data including emission distributions, stake dynamics, and APR calculations.

```bash
# Analyze emission distributions
crunch analyze emissions --weeks 52

# Analyze stake distribution
crunch analyze stakes --top 20

# Calculate APR metrics
crunch analyze apr

# Analyze a specific account
crunch analyze account ABC123...

# Export data for external analysis
crunch analyze export --weeks 52 --output-file data.csv
```

### Model

Utilities for validating, tracking, and analyzing ML model submissions in CrunchDAO competitions.

```bash
# Validate a model file
crunch model validate my_model.pkl --competition DataSci2024

# View submission history
crunch model history DataSci2024

# Compare two models
crunch model compare bot1 bot2 --competition DataSci2024

# Get detailed statistics
crunch model stats bot1 --competition DataSci2024

# Package a model for submission
crunch model package my_model.pkl --name bot1
```

## Global Options

All extensions support the same global options as the main CLI:

```bash
-n, --network <network>  Solana network (mainnet-beta|testnet|devnet|localhost)
-w, --wallet <path>      Path to wallet keypair
-u, --url <url>          Custom RPC URL
-o, --output <format>    Output format (json|table|yaml)
-v, --verbose            Enable verbose logging
-q, --quiet              Suppress non-essential output
--dry-run                Preview without executing
```

## Configuration

The extensions read configuration from `~/.crunch/config.json`, shared with the main CLI:

```json
{
  "network": "devnet",
  "wallet": "~/.config/solana/devnet.json",
  "output": "table"
}
```

Environment variables set by the parent CLI are also respected:
- `CRUNCH_NETWORK`
- `CRUNCH_WALLET`
- `CRUNCH_URL`
- `CRUNCH_OUTPUT`
- `CRUNCH_VERBOSE`
- `CRUNCH_QUIET`
- `CRUNCH_DRY_RUN`

## Development

### Setup

```bash
cd packages/python-cli
pip install -e ".[dev]"
```

### Creating New Extensions

Extensions are Python CLI commands that follow the naming convention `crunch-<name>`. To create a new extension:

1. Create a new file in `crunch_cli/commands/<name>.py`
2. Define a Click group with the `CrunchGroup` class
3. Add the entry point in `pyproject.toml`:
   ```toml
   [project.scripts]
   crunch-<name> = "crunch_cli.commands.<name>:main"
   ```

Example extension structure:

```python
#!/usr/bin/env python3
import click
from crunch_cli.commands.base import CrunchGroup, common_options, handle_errors
from crunch_cli.output import info, output, success

@click.group(
    cls=CrunchGroup,
    extension_description="My custom extension",
)
def cli():
    """My extension description."""
    pass

@cli.command()
@common_options
@handle_errors
def my_command():
    """Do something useful."""
    info("Hello from my extension!")

def main():
    cli()

if __name__ == "__main__":
    main()
```

### Testing

```bash
pytest tests/
```

### Building

```bash
pip install build
python -m build
```

## Integration with Modeling Tools

The simulate extension integrates with the tokenomics modeling tools from the `modeling/` directory:

```bash
# Install modeling tools
cd modeling
pip install -e .

# Now simulations can use the full simulation engine
crunch simulate run scenarios/baseline.yaml --weeks 104 --plot
```

## License

MIT

## Contributing

Please see the main repository's contributing guidelines.
