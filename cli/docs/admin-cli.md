# Admin CLI Documentation

The Admin CLI (`@crunchdao/admin-cli`) provides administrative operations for the CrunchDAO Protocol. These commands typically require multisig authorization and are used for system-level configuration.

## Installation

```bash
npm install -g @crunchdao/admin-cli
```

## Usage

```bash
crunch-admin <command> [options] [arguments]
```

## Global Options

All commands support these global options:

- `-n, --network <network>` - Solana network (localnet, devnet, mainnet)
- `-w, --wallet <wallet>` - Path to wallet keypair file
- `-l, --loglevel <level>` - Log level (debug, info, warn, error)

## Commands

### `create-config`

Create a new coordinator configuration.

**Usage:**
```bash
crunch-admin create-config <config.json>
```

**Arguments:**
- `config.json` - JSON string containing configuration parameters

**Configuration Parameters:**
```json
{
  "foundationWallet": "path/to/foundation-keypair.json",
  "burnWallet": "path/to/burn-keypair.json", 
  "usdcMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "burnMarginPercentage": 500,
  "foundationMarginPercentage": 1000,
  "claimExpirySeconds": 2592000
}
```

**Example:**
```bash
crunch-admin create-config '{
  "foundationWallet": "accounts/foundation-keypair.json",
  "burnWallet": "accounts/burn-keypair.json",
  "usdcMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "burnMarginPercentage": 500,
  "foundationMarginPercentage": 1000,
  "claimExpirySeconds": 2592000
}'
```

**Description:**
Creates the global coordinator configuration that defines:
- Foundation and burn wallet addresses
- USDC mint for payments
- Margin percentages for burns and foundation
- Claim expiry time in seconds

---

### `approve`

Approve a coordinator to participate in the protocol.

**Usage:**
```bash
crunch-admin approve <coordinator_address>
```

**Arguments:**
- `coordinator_address` - Public key of the coordinator to approve

**Example:**
```bash
crunch-admin approve 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM
```

**Description:**
Grants approval status to a coordinator, allowing them to create and manage competitions. This is typically done after vetting the coordinator.

---

### `setup-margin-atas`

Set up Associated Token Accounts (ATAs) for margin management.

**Usage:**
```bash
crunch-admin setup-margin-atas
```

**Example:**
```bash
crunch-admin setup-margin-atas
```

**Description:**
Creates and initializes the Associated Token Accounts needed for:
- Foundation margin collection
- Burn mechanism operations
- Protocol fee management

---

### `update-claim-expiry`

Update the claim expiry time for rewards.

**Usage:**
```bash
crunch-admin update-claim-expiry <seconds>
```

**Arguments:**
- `seconds` - New expiry time in seconds

**Example:**
```bash
# Set expiry to 30 days (2592000 seconds)
crunch-admin update-claim-expiry 2592000
```

**Description:**
Updates the global configuration to change how long participants have to claim their rewards after a competition ends.

---

### `config`

Manage global CLI configuration.

**Usage:**
```bash
crunch-admin config [options]
```

**Options:**
- `--set <key> <value>` - Set a configuration value
- `--show` - Display current configuration
- `--use-profile <profile>` - Switch to a configuration profile

**Examples:**
```bash
# Set network to devnet
crunch-admin config --set network devnet

# Set default wallet
crunch-admin config --set wallet accounts/admin-keypair.json

# Show current configuration
crunch-admin config --show

# Use staging profile
crunch-admin config --use-profile staging
```

## Configuration File

The Admin CLI uses a global configuration file at `~/.crunch/config.json`:

```json
{
  "network": "localnet",
  "wallet": "accounts/admin-keypair.json",
  "loglevel": "info",
  "profiles": {
    "staging": {
      "network": "devnet",
      "wallet": "accounts/staging-admin.json"
    },
    "production": {
      "network": "mainnet",
      "wallet": "accounts/prod-admin.json"
    }
  }
}
```

## Security Considerations

⚠️ **Important Security Notes:**

1. **Multisig Required**: Most admin operations require multisig approval in production
2. **Wallet Security**: Admin wallets control significant protocol functions
3. **Network Verification**: Always verify you're on the correct network
4. **Configuration Validation**: Validate all configuration parameters before execution

## Common Workflows

### Initial Protocol Setup
```bash
# 1. Create coordinator configuration
crunch-admin create-config '<config-json>'

# 2. Setup margin accounts
crunch-admin setup-margin-atas

# 3. Approve initial coordinators
crunch-admin approve <coordinator1>
crunch-admin approve <coordinator2>
```

### Coordinator Management
```bash
# Approve new coordinator
crunch-admin approve <new-coordinator-address>

# Update claim expiry if needed
crunch-admin update-claim-expiry 2592000
```

## Error Handling

Common errors and solutions:

- **"Foundation wallet or burn wallet is not provided"** - Ensure both wallet paths are specified in config
- **"Burn margin percentage or foundation margin percentage is too high"** - Check against protocol limits
- **"Insufficient permissions"** - Verify admin wallet has required authority
- **"Network connection failed"** - Check network configuration and RPC endpoint

## Legacy Migration

Migrating from legacy admin CLI:

| Legacy Command | New Command |
|---|---|
| `ts-node ./cli/admin-cli.ts -n devnet -w admin.json -c createConfig <config>` | `crunch-admin create-config <config>` |
| `ts-node ./cli/admin-cli.ts -n devnet -w admin.json -c approve <addr>` | `crunch-admin approve <addr>` |
| `ts-node ./cli/admin-cli.ts -n devnet -w admin.json -c setup-margin-atas` | `crunch-admin setup-margin-atas` |