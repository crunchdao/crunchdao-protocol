# CrunchDAO CLI Packages

This directory contains separate CLI packages for different personas in the CrunchDAO ecosystem. These packages are located under `cli/packages/` to keep all CLI-related code organized together.

## Available Packages

### @crunchdao/admin-cli
Administrative operations for CrunchDAO Protocol.

**Installation:**
```bash
npm install -g @crunchdao/admin-cli
```

**Commands:**
```bash
crunch-admin create-config <config.json>
crunch-admin approve <coordinator_address>
crunch-admin setup-margin-atas
crunch-admin update-claim-expiry <seconds>
crunch-admin config --show
```

### @crunchdao/coordinator-cli
Coordinator management operations.

**Installation:**
```bash
npm install -g @crunchdao/coordinator-cli
```

**Commands:**
```bash
crunch-coordinator register <name>
crunch-coordinator get <owner_address>
crunch-coordinator get-config
crunch-coordinator config --show
```

### @crunchdao/cruncher-cli
Participant operations (cruncher registration, model submission, claiming).

**Installation:**
```bash
npm install -g @crunchdao/cruncher-cli
```

**Commands:**
```bash
crunch-cruncher create <name>
crunch-cruncher register <crunch_name> <cruncher_name>
crunch-cruncher get-address <name>
crunch-cruncher get [wallet_address]
crunch-cruncher model add <crunch_name> <model_id> <submission_id> <resource_id> <hardware_type> <desired_state>
crunch-cruncher claim <crunch_name>
crunch-cruncher config --show
```

## Global Configuration

All CLI packages share a global configuration file located at `~/.crunch/config.json`.

**Default configuration:**
```json
{
  "network": "localnet",
  "wallet": "~/.config/solana/id.json",
  "loglevel": "info",
  "profiles": {}
}
```

**Configuration commands (available in all CLIs):**
```bash
# Set configuration values
crunch-admin config --set network devnet
crunch-coordinator config --set wallet accounts/my-keypair.json

# Show current configuration
crunch-cruncher config --show

# Create and use profiles
crunch-admin config --use-profile staging
```

## Development

**Build all CLI packages:**
```bash
yarn build:cli
```

**Build individual packages:**
```bash
yarn workspace @crunchdao/admin-cli build
yarn workspace @crunchdao/coordinator-cli build
yarn workspace @crunchdao/cruncher-cli build
```

**Development mode:**
```bash
yarn workspace @crunchdao/admin-cli dev
```

## Package Structure

Each package follows the same structure:
```
package-name/
├── src/
│   ├── index.ts           # CLI entry point
│   ├── commands/          # Command implementations
│   └── lib/               # Shared utilities
│       ├── config.ts      # Configuration management
│       ├── provider.ts    # Anchor provider setup
│       └── base-command.ts # Base command class
├── bin/                   # Binary scripts
├── package.json
└── tsconfig.json
```

## Migration from Legacy CLIs

The legacy CLI files in the `cli/` directory are deprecated. Use the new persona-based packages instead:

- `cli/admin-cli.ts` → `@crunchdao/admin-cli`
- `cli/coordinator-cli.ts` → `@crunchdao/coordinator-cli`
- `cli/cruncher-cli.ts` → `@crunchdao/cruncher-cli`