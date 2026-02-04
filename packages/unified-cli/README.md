# CrunchDAO Unified CLI

A unified command-line interface for the CrunchDAO Protocol, replacing the fragmented `admin-cli`, `coordinator-cli`, `cruncher-cli`, and `staker-cli` packages.

## Installation

```bash
npm install -g @crunchdao/cli
```

## Quick Start

```bash
# Configure your environment
crunch config set network devnet
crunch config set wallet ~/.config/solana/devnet.json

# Check your setup
crunch config show

# Register as a coordinator
crunch coordinator register "MyCoordinator"

# Or register as a cruncher
crunch cruncher register <coordinator-address> "MyBot"
```

## Command Structure

The CLI is organized by functional domains rather than user roles:

- `crunch admin` - Administrative operations (requires admin privileges)
- `crunch coordinator` - Coordinator-specific operations
- `crunch cruncher` - Participant/cruncher operations
- `crunch staking` - All staking-related operations
- `crunch competition` - Competition management and participation
- `crunch governance` - Governance proposals and voting
- `crunch token` - Token management operations
- `crunch config` - Global configuration management

## Global Options

All commands support these global options:

- `-n, --network <network>` - Solana network (mainnet-beta|testnet|devnet|localhost)
- `-w, --wallet <path>` - Path to wallet keypair file
- `-u, --url <url>` - Custom RPC URL (overrides network)
- `-o, --output <format>` - Output format (json|table|yaml)
- `-v, --verbose` - Enable verbose logging
- `-q, --quiet` - Suppress non-error output
- `--dry-run` - Show what would be executed without running
- `--timeout <seconds>` - Command timeout in seconds

## Examples

### Staking Operations

```bash
# Deposit tokens for staking
crunch staking deposit 1000

# Delegate to a coordinator
crunch staking delegate 7x8yF...3k9L 500

# Check positions and rewards
crunch staking positions
crunch staking rewards

# Claim rewards
crunch staking claim
```

### Competition Management

```bash
# List all competitions
crunch competition list

# Get competition details
crunch competition get "DataSci2024"

# Join a competition (as cruncher)
crunch competition join "DataSci2024"

# Create competition (as coordinator)
crunch coordinator competition create "Q1-2024" 10000
```

### Model Management

```bash
# Add a model to a competition
crunch cruncher model add "DataSci2024" "bot1" "submission123" "resource456" "gpu" "start"

# List models in a competition
crunch cruncher model list "DataSci2024"

# Update model
crunch cruncher model update "DataSci2024" "bot1" '{"state": "stop"}'
```

## Configuration

The CLI uses a global configuration file stored at `~/.crunch/config.json`:

```bash
# Set default network
crunch config set network devnet

# Set default wallet
crunch config set wallet ~/.config/solana/devnet.json

# View current configuration
crunch config show

# Validate configuration
crunch config validate
```

## Git-style Extensions

The CLI supports a git-style extension system. Any executable named `crunch-<command>` in your PATH will be automatically available as `crunch <command>`.

### Installing Python Extensions

Python extensions are available via pip:

```bash
pip install crunch-cli
```

This installs the following extensions:
- `crunch simulate` - Run tokenomics simulations
- `crunch analyze` - Analyze protocol data
- `crunch model` - Model management utilities

### Using Extensions

```bash
# List available extensions
crunch extensions list

# Get info about an extension
crunch extensions info simulate

# Use an extension (automatically discovered)
crunch simulate run scenarios/baseline.yaml --weeks 52
crunch analyze apr --coordinator ABC123...
crunch model validate my_model.pkl
```

### Extension Discovery

Extensions are discovered from:
1. **npm packages** - Any package that installs a `crunch-<name>` executable
2. **pip packages** - Python packages like `crunch-cli` that provide entry points
3. **PATH executables** - Any `crunch-<name>` executable in your system PATH

### Creating Custom Extensions

You can create your own extensions in any language. The extension just needs to:
1. Be named `crunch-<command>` (e.g., `crunch-myext`)
2. Be executable and in PATH
3. Optionally support `--crunch-extension-info` to provide metadata

#### Node.js Extension Example

```javascript
#!/usr/bin/env node
// crunch-hello
console.log('Hello from my extension!');
```

#### Python Extension Example

```python
#!/usr/bin/env python3
# crunch-hello
import click

@click.command()
def main():
    """My custom crunch extension."""
    click.echo('Hello from Python!')

if __name__ == '__main__':
    main()
```

#### Shell Script Example

```bash
#!/bin/bash
# crunch-hello
echo "Hello from shell!"
```

### Extension Environment Variables

When the CLI executes an extension, it sets environment variables for context:

| Variable | Description |
|----------|-------------|
| `CRUNCH_PARENT=1` | Indicates running as an extension |
| `CRUNCH_NETWORK` | Selected network (mainnet-beta/devnet/etc) |
| `CRUNCH_WALLET` | Wallet path if specified |
| `CRUNCH_URL` | RPC URL if specified |
| `CRUNCH_OUTPUT` | Output format (json/table/yaml) |
| `CRUNCH_VERBOSE` | "1" if verbose mode |
| `CRUNCH_QUIET` | "1" if quiet mode |
| `CRUNCH_DRY_RUN` | "1" if dry-run mode |

## Migration from Legacy CLIs

For users migrating from the old CLI structure, here's a mapping of common commands:

| Old Command | New Command |
|-------------|-------------|
| `crunch-admin coordinator approve <addr>` | `crunch admin coordinator approve <addr>` |
| `crunch-cruncher register <coord> <name>` | `crunch cruncher register <coord> <name>` |
| `crunch-staker deposit <amount>` | `crunch staking deposit <amount>` |
| `crunch-coordinator register <name>` | `crunch coordinator register <name>` |

## Development

This package uses TypeScript and includes:

- **Commander.js** for CLI framework
- **Chalk** for colored output
- **CLI-table3** for table formatting
- **Ora** for loading spinners
- **YAML** for YAML output support

### Building

```bash
npm run build
```

### Development Mode

```bash
npm run dev
```

## Architecture

The unified CLI follows these principles:

1. **Domain-based organization** - Commands grouped by functionality, not user role
2. **Consistent global options** - Same flags work across all commands
3. **Enhanced help system** - Rich help text with examples and documentation links
4. **Multiple output formats** - Support for table, JSON, and YAML output
5. **Robust error handling** - Clear error messages and validation
6. **Configuration management** - Global config with validation and defaults

## Contributing

Please see the main repository's contributing guidelines.

## License

MIT