# CrunchDAO CLI Documentation

This directory contains comprehensive documentation for all CrunchDAO CLI packages.

## Available CLI Packages

- **[Admin CLI](./admin-cli.md)** - Administrative operations for CrunchDAO Protocol
- **[Coordinator CLI](./coordinator-cli.md)** - Coordinator management operations  
- **[Crunch CLI](./crunch-cli.md)** - Competition lifecycle management
- **[Staking CLI](./staking-cli.md)** - Staking pool operations
- **[Configuration Guide](./configuration.md)** - Global configuration management

## Quick Start

### Installation
```bash
# Install specific CLI packages
npm install -g @crunchdao/admin-cli
npm install -g @crunchdao/coordinator-cli
npm install -g @crunchdao/crunch-cli
npm install -g @crunchdao/staking-cli

# Or install all at once
npm install -g @crunchdao/admin-cli @crunchdao/coordinator-cli @crunchdao/crunch-cli @crunchdao/staking-cli
```

### Basic Usage
```bash
# Admin operations
crunch-admin create-config <config.json>
crunch-admin approve <coordinator_address>

# Coordinator operations
crunch-coordinator register <name>
crunch-coordinator get-config

# Crunch management
crunch-crunch create <name> <payout> <max_models>
crunch-crunch start <crunch_name>

# Staking operations
crunch-staking create-config <config.json>
crunch-staking create-pool <account>
```

### Global Configuration
All CLI packages share a global configuration file at `~/.crunch/config.json`:

```bash
# Set network and wallet globally
crunch-admin config --set network devnet
crunch-admin config --set wallet accounts/my-keypair.json

# View current configuration
crunch-admin config --show
```

## Migration from Legacy CLIs

The new persona-based CLIs replace the verbose legacy commands:

| Legacy Command | New Command |
|---|---|
| `ts-node ./cli/admin-cli.ts -n devnet -w wallet.json -c approve <addr>` | `crunch-admin approve <addr>` |
| `ts-node ./cli/coordinator-cli.ts -n devnet -w wallet.json -c register <name>` | `crunch-coordinator register <name>` |
| `ts-node ./cli/crunch-cli.ts -n devnet -w wallet.json -c create-crunch <name> 10 2` | `crunch-crunch create <name> 10 2` |

## Development

### Building
```bash
# Build all CLI packages
yarn build:cli

# Build specific package
yarn workspace @crunchdao/admin-cli build
```

### Local Development
```bash
# Watch mode for development
yarn workspace @crunchdao/admin-cli dev
```

## Support

For issues or questions:
- Check the specific CLI documentation for detailed command usage
- Review the [Configuration Guide](./configuration.md) for setup issues
- Submit issues to the repository