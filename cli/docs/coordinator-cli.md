# Coordinator CLI Documentation

The Coordinator CLI (`@crunchdao/coordinator-cli`) provides operations for coordinator management within the CrunchDAO Protocol. Coordinators are entities that manage competitions and handle participant interactions.

## Installation

```bash
npm install -g @crunchdao/coordinator-cli
```

## Usage

```bash
crunch-coordinator <command> [options] [arguments]
```

## Global Options

All commands support these global options:

- `-n, --network <network>` - Solana network (localnet, devnet, mainnet)
- `-w, --wallet <wallet>` - Path to wallet keypair file
- `-l, --loglevel <level>` - Log level (debug, info, warn, error)

## Commands

### `register`

Register a new coordinator with the protocol.

**Usage:**
```bash
crunch-coordinator register <name>
```

**Arguments:**
- `name` - Unique name for the coordinator

**Example:**
```bash
crunch-coordinator register "AI Research Lab"
```

**Description:**
Registers the wallet as a coordinator with the given name. The coordinator must later be approved by protocol admins before they can create competitions.

**Requirements:**
- Coordinator name must be unique
- Wallet must have sufficient SOL for account creation
- Name should be descriptive and professional

---

### `get`

Retrieve coordinator details by owner address.

**Usage:**
```bash
crunch-coordinator get <owner_address>
```

**Arguments:**
- `owner_address` - Public key of the coordinator owner

**Example:**
```bash
crunch-coordinator get 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM
```

**Output Example:**
```json
{
  "address": "C7xQ...",
  "account": {
    "owner": "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
    "name": "AI Research Lab",
    "approved": true,
    "bump": 254
  }
}
```

**Description:**
Fetches and displays detailed information about a coordinator, including:
- Coordinator account address
- Owner public key
- Coordinator name
- Approval status
- Account bump seed

---

### `get-config`

Display the current coordinator configuration.

**Usage:**
```bash
crunch-coordinator get-config
```

**Example:**
```bash
crunch-coordinator get-config
```

**Output Example:**
```json
{
  "address": "4xH2...",
  "bump": 255,
  "coordinatorAdminAuthority": "8mKv...",
  "rewardProgramAuthority": "8mKv...",
  "slashCustody": "8mKv...",
  "usdcMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "burnMarginPercentage": 500,
  "foundationMarginPercentage": 1000,
  "claimExpirySeconds": 2592000,
  "foundationWallet": "9mN8...",
  "proposedCoordinatorAdminAuthority": null
}
```

**Description:**
Retrieves and displays the global coordinator configuration, including:
- Administrative authorities
- USDC mint configuration
- Margin percentages
- Claim expiry settings
- Foundation wallet address

---

### `config`

Manage global CLI configuration.

**Usage:**
```bash
crunch-coordinator config [options]
```

**Options:**
- `--set <key> <value>` - Set a configuration value
- `--show` - Display current configuration
- `--use-profile <profile>` - Switch to a configuration profile

**Examples:**
```bash
# Set network to devnet
crunch-coordinator config --set network devnet

# Set default wallet
crunch-coordinator config --set wallet accounts/coordinator-keypair.json

# Show current configuration
crunch-coordinator config --show

# Use staging profile
crunch-coordinator config --use-profile staging
```

## Configuration File

The Coordinator CLI uses a global configuration file at `~/.crunch/config.json`:

```json
{
  "network": "localnet",
  "wallet": "accounts/coordinator-keypair.json",
  "loglevel": "info",
  "profiles": {
    "staging": {
      "network": "devnet",
      "wallet": "accounts/staging-coordinator.json"
    },
    "production": {
      "network": "mainnet",
      "wallet": "accounts/prod-coordinator.json"
    }
  }
}
```

## Common Workflows

### Becoming a Coordinator

1. **Register as coordinator:**
   ```bash
   crunch-coordinator register "Your Organization Name"
   ```

2. **Check registration status:**
   ```bash
   crunch-coordinator get <your-wallet-address>
   ```

3. **Wait for admin approval** (external process)

4. **Verify approval status:**
   ```bash
   crunch-coordinator get <your-wallet-address>
   ```

### Monitoring Protocol Configuration

```bash
# Check current protocol settings
crunch-coordinator get-config

# Monitor your coordinator status
crunch-coordinator get <your-address>
```

## Coordinator States

Coordinators can be in different states:

- **Registered**: Coordinator is registered but not yet approved
- **Approved**: Coordinator can create and manage competitions
- **Suspended**: Coordinator approval has been revoked (requires admin action)

## Error Handling

Common errors and solutions:

- **"Coordinator name already exists"** - Choose a different, unique name
- **"Insufficient SOL for transaction"** - Ensure wallet has enough SOL for fees
- **"Coordinator not found"** - Verify the owner address is correct
- **"Network connection failed"** - Check network configuration

## Integration with Other CLIs

After becoming an approved coordinator, you can use other CLI tools:

```bash
# Create competitions (requires coordinator approval)
crunch-crunch create "Competition Name" 1000 5

# Manage competition lifecycle
crunch-crunch start "Competition Name"
```

## Legacy Migration

Migrating from legacy coordinator CLI:

| Legacy Command | New Command |
|---|---|
| `ts-node ./cli/coordinator-cli.ts -n devnet -w coord.json -c register <name>` | `crunch-coordinator register <name>` |
| `ts-node ./cli/coordinator-cli.ts -n devnet -w coord.json -c get <addr>` | `crunch-coordinator get <addr>` |
| `ts-node ./cli/coordinator-cli.ts -n devnet -w coord.json -c getConfig` | `crunch-coordinator get-config` |

## Best Practices

1. **Professional Names**: Use clear, professional coordinator names
2. **Secure Wallets**: Keep coordinator wallet keys secure
3. **Regular Monitoring**: Check coordinator status regularly
4. **Network Consistency**: Always verify you're on the correct network
5. **Backup Keys**: Maintain secure backups of coordinator keypairs