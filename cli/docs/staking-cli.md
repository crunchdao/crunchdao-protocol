# Staking CLI Documentation

The Staking CLI (`@crunchdao/staking-cli`) provides operations for managing staking pools and reward distribution within the CrunchDAO Protocol. This includes creating staking configurations, managing pools, and distributing rewards.

## Installation

```bash
npm install -g @crunchdao/staking-cli
```

## Usage

```bash
crunch-staking <command> [options] [arguments]
```

## Global Options

All commands support these global options:

- `-n, --network <network>` - Solana network (localnet, devnet, mainnet)
- `-w, --wallet <wallet>` - Path to wallet keypair file
- `-l, --loglevel <level>` - Log level (debug, info, warn, error)

## Commands

### `create-config`

Create a new staking configuration.

**Usage:**
```bash
crunch-staking create-config <config.json>
```

**Arguments:**
- `config.json` - JSON string containing staking configuration parameters

**Configuration Parameters:**
```json
{
  "crnchMint": "9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E",
  "stakingAdminAuthority": "8mKvXwFY3L2RqUbN7oQ9Zt4BdGcPeJ5rAmNvH6qK9xWs"
}
```

**Example:**
```bash
crunch-staking create-config '{
  "crnchMint": "9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E",
  "stakingAdminAuthority": "8mKvXwFY3L2RqUbN7oQ9Zt4BdGcPeJ5rAmNvH6qK9xWs"
}'
```

**Description:**
Creates the global staking configuration that defines:
- CRNCH token mint address for staking
- Staking admin authority for governance
- System-wide staking parameters

**Requirements:**
- Valid CRNCH mint address
- Admin authority with appropriate permissions
- Sufficient SOL for account creation

---

### `create-pool`

Create a new staking pool.

**Usage:**
```bash
crunch-staking create-pool <staking_account>
```

**Arguments:**
- `staking_account` - Public key of the staking account to create pool for

**Example:**
```bash
crunch-staking create-pool 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM
```

**Description:**
Creates a new staking pool associated with the specified account. This pool will:
- Accept CRNCH token deposits
- Calculate and distribute staking rewards
- Track participant stakes and rewards

**Requirements:**
- Valid staking account address
- Staking configuration must exist
- Sufficient SOL for pool creation

---

### `get-config`

Display the current staking configuration.

**Usage:**
```bash
crunch-staking get-config
```

**Example:**
```bash
crunch-staking get-config
```

**Output Example:**
```json
{
  "address": "4xH2...",
  "bump": 255,
  "crnchMint": "9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E",
  "stakingAdminAuthority": "8mKvXwFY3L2RqUbN7oQ9Zt4BdGcPeJ5rAmNvH6qK9xWs"
}
```

**Description:**
Retrieves and displays the global staking configuration, including:
- Staking config account address
- CRNCH mint configuration
- Admin authority settings
- System parameters

---

### `distribute-staking-rewards`

Process staking reward distribution (in development).

**Usage:**
```bash
crunch-staking distribute-staking-rewards
```

**Example:**
```bash
crunch-staking distribute-staking-rewards
```

**Description:**
⚠️ **Under Development**: This command is currently being implemented to:
- Fetch eligible checkpoints for reward processing
- Calculate staking rewards based on emission parameters
- Distribute rewards to staking participants
- Mark checkpoints as processed

**Current Status:**
- Fetches checkpoints for processing
- TODO: Implement emission parameter retrieval
- TODO: Calculate and distribute rewards
- TODO: Mark checkpoints as processed

---

### `config`

Manage global CLI configuration.

**Usage:**
```bash
crunch-staking config [options]
```

**Options:**
- `--set <key> <value>` - Set a configuration value
- `--show` - Display current configuration
- `--use-profile <profile>` - Switch to a configuration profile

**Examples:**
```bash
# Set network to devnet
crunch-staking config --set network devnet

# Set default wallet
crunch-staking config --set wallet accounts/staking-admin.json

# Show current configuration
crunch-staking config --show

# Use staging profile
crunch-staking config --use-profile staging
```

## Configuration File

The Staking CLI uses a global configuration file at `~/.crunch/config.json`:

```json
{
  "network": "localnet",
  "wallet": "accounts/staking-admin.json",
  "loglevel": "info",
  "profiles": {
    "staging": {
      "network": "devnet",
      "wallet": "accounts/staging-staking.json"
    },
    "production": {
      "network": "mainnet",
      "wallet": "accounts/prod-staking.json"
    }
  }
}
```

## Staking System Overview

The CrunchDAO staking system consists of:

1. **Staking Configuration**: Global settings for the staking system
2. **Staking Pools**: Individual pools for different staking opportunities
3. **Reward Distribution**: Automated distribution based on competition outcomes
4. **Emission Schedule**: Token emission parameters for reward calculation

## Common Workflows

### Initial Staking Setup

1. **Create staking configuration:**
   ```bash
   crunch-staking create-config '{
     "crnchMint": "9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E",
     "stakingAdminAuthority": "8mKvXwFY3L2RqUbN7oQ9Zt4BdGcPeJ5rAmNvH6qK9xWs"
   }'
   ```

2. **Verify configuration:**
   ```bash
   crunch-staking get-config
   ```

3. **Create staking pools as needed:**
   ```bash
   crunch-staking create-pool <account-address>
   ```

### Pool Management

```bash
# Create a new staking pool
crunch-staking create-pool 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM

# Check configuration
crunch-staking get-config

# Process rewards (when implemented)
crunch-staking distribute-staking-rewards
```

## Staking Pool States

Staking pools can be in different states:

- **Active**: Pool is accepting stakes and calculating rewards
- **Paused**: Pool is temporarily disabled
- **Ended**: Pool has completed its staking period

## Integration with Competition System

The staking system integrates with the competition system to:

1. **Reward Distribution**: Distribute CRNCH tokens based on competition outcomes
2. **Checkpoint Processing**: Use competition checkpoints to trigger reward calculations
3. **Emission Schedule**: Follow predefined token emission schedules

## Error Handling

Common errors and solutions:

- **"The Config is not set. Create the config first."** - Run `create-config` before other operations
- **"Invalid CRNCH mint address"** - Verify the mint address is correct for your network
- **"Insufficient admin permissions"** - Ensure wallet has staking admin authority
- **"Staking pool already exists"** - Check if pool exists before creation

## Token Economics

The staking system implements:

- **CRNCH Token Staking**: Users stake CRNCH tokens in pools
- **Reward Emission**: Tokens are emitted based on competition outcomes
- **Proportional Distribution**: Rewards distributed proportional to stake size
- **Time-based Multipliers**: Longer staking periods may receive bonuses

## Security Considerations

⚠️ **Important Security Notes:**

1. **Admin Keys**: Staking admin keys control significant protocol functions
2. **Mint Validation**: Always verify CRNCH mint addresses
3. **Network Verification**: Ensure you're on the correct network
4. **Pool Verification**: Verify pool addresses before operations

## Development Status

Current implementation status:

- ✅ **Configuration Management**: Create and retrieve staking configs
- ✅ **Pool Creation**: Create new staking pools
- 🚧 **Reward Distribution**: Under active development
- 📋 **Pool Management**: Planned for future releases
- 📋 **Emission Schedules**: Planned for future releases

## Legacy Migration

Migrating from legacy staking CLI:

| Legacy Command | New Command |
|---|---|
| `ts-node ./cli/staking-cli.ts -n devnet -w admin.json -c createConfig <config>` | `crunch-staking create-config <config>` |
| `ts-node ./cli/staking-cli.ts -n devnet -w admin.json -c createPool <account>` | `crunch-staking create-pool <account>` |
| `ts-node ./cli/staking-cli.ts -n devnet -w admin.json -c getConfig` | `crunch-staking get-config` |

## Future Enhancements

Planned features for upcoming releases:

- **Advanced Pool Management**: Pool suspension, modification, and closure
- **Reward History**: Track and query historical reward distributions  
- **Delegation**: Allow users to delegate staking to validators
- **Slashing Protection**: Implement slashing mechanisms for protocol violations
- **Multi-token Support**: Support for additional token types in staking