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
- `-m, --multisig <address>` - Squads multisig address for admin operations

### Multisig Operations

When the `--multisig` parameter is provided, commands will create multisig proposals instead of executing directly. This is the recommended approach for production environments.

**Direct Execution (Development/Testing):**
```bash
crunch-admin update-burn-margin-percentage 10
```

**Multisig Proposal (Production):**
```bash
crunch-admin --multisig 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM update-burn-margin-percentage 10
```

The multisig proposal will need to be approved by the required number of signers before execution.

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

**Examples:**
```bash
# Development/testing (direct execution)
crunch-admin approve 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM

# Production (multisig proposal)
crunch-admin --multisig <multisig-address> approve 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM
```

**Description:**
Grants approval status to a coordinator, allowing them to create and manage competitions. This is typically done after vetting the coordinator. This is a critical administrative operation that typically requires multisig approval in production.

---

### `setup-margin-atas`

Set up Associated Token Accounts (ATAs) for margin management.

**Usage:**
```bash
crunch-admin setup-margin-atas
```

**Examples:**
```bash
# Development/testing (direct execution)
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

### `update-burn-margin-percentage`

Update the burn margin percentage for the protocol.

**Usage:**
```bash
crunch-admin update-burn-margin-percentage <percentage>
```

**Arguments:**
- `percentage` - Burn margin percentage (0-100)

**Example:**
```bash
# Set burn margin to 10%
crunch-admin update-burn-margin-percentage 10
```

**Description:**
Updates the global protocol configuration to change the percentage of rewards that are burned. This affects the tokenomics and should be used carefully.

---

### `update-foundation-margin-percentage`

Update the foundation margin percentage for the protocol.

**Usage:**
```bash
crunch-admin update-foundation-margin-percentage <percentage>
```

**Arguments:**
- `percentage` - Foundation margin percentage (0-100)

**Example:**
```bash
# Set foundation margin to 5%
crunch-admin update-foundation-margin-percentage 5
```

**Description:**
Updates the global protocol configuration to change the percentage of rewards allocated to the foundation. This affects protocol revenue distribution.

---

### `update-foundation-wallet`

Update the foundation wallet address.

**Usage:**
```bash
crunch-admin update-foundation-wallet <wallet>
```

**Arguments:**
- `wallet` - Base58 encoded public key of the new foundation wallet

**Examples:**
```bash
# Development/testing (direct execution)
crunch-admin update-foundation-wallet 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM

# Production (multisig proposal)
crunch-admin --multisig <multisig-address> update-foundation-wallet 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM
```

**Description:**
Changes the wallet address that receives foundation margin payments. This is a critical security operation that should be carefully verified and typically requires multisig approval in production.

---

### `update-burn-wallet`

Update the burn wallet address.

**Usage:**
```bash
crunch-admin update-burn-wallet <wallet>
```

**Arguments:**
- `wallet` - Base58 encoded public key of the new burn wallet

**Examples:**
```bash
# Development/testing (direct execution)
crunch-admin update-burn-wallet 11111111111111111111111111111112

# Production (multisig proposal)
crunch-admin --multisig <multisig-address> update-burn-wallet 11111111111111111111111111111112
```

**Description:**
Changes the wallet address used for burning tokens. Typically set to a burn address (all 1's) or a controlled wallet for token management. This is a critical security operation that typically requires multisig approval in production.

---

### `propose-coordinator-authority`

Propose a new coordinator authority (admin).

**Usage:**
```bash
crunch-admin propose-coordinator-authority <authority>
```

**Arguments:**
- `authority` - Base58 encoded public key of the proposed new authority

**Examples:**
```bash
# Development/testing (direct execution)
crunch-admin propose-coordinator-authority 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM

# Production (multisig proposal)
crunch-admin --multisig <multisig-address> propose-coordinator-authority 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM
```

**Description:**
Initiates the two-step process for transferring admin authority. The proposed authority must accept the role using `accept-coordinator-authority`. This is a critical security operation that typically requires multisig approval in production.

---

### `accept-coordinator-authority`

Accept proposed coordinator authority.

**Usage:**
```bash
crunch-admin accept-coordinator-authority
```

**Example:**
```bash
crunch-admin accept-coordinator-authority
```

**Description:**
Accepts a proposed authority transfer. Must be signed by the wallet that was proposed as the new authority.

---

### `list-coordinators`

List all coordinators with their details.

**Usage:**
```bash
crunch-admin list-coordinators
```

**Example:**
```bash
crunch-admin list-coordinators
```

**Description:**
Retrieves and displays information about all coordinators in the protocol, including:
- Coordinator name
- Authority public key (owner wallet)
- Coordinator account public key (PDA address)
- Current state (e.g., Active, Pending, Rejected)
- Bump seed used for PDA derivation

This command is useful for monitoring coordinator registrations and their current status in the system.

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
crunch-admin config set network devnet

# Set default wallet
crunch-admin config set wallet accounts/admin-keypair.json

# Show current configuration
crunch-admin config show

# Use staging profile
crunch-admin config use-profile staging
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

1. **Multisig Required**: Most admin operations require multisig approval in production. Always use the `--multisig` parameter for production deployments
2. **Wallet Security**: Admin wallets control significant protocol functions. Store them securely and never share private keys
3. **Network Verification**: Always verify you're on the correct network before executing commands
4. **Configuration Validation**: Validate all configuration parameters before execution, especially wallet addresses and percentages
5. **Two-Factor Operations**: Authority transfers require both proposal and acceptance steps for security

## Common Workflows

### Initial Protocol Setup
```bash
# Development/testing - direct execution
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
# Development/testing - direct execution
crunch-admin approve <new-coordinator-address>
crunch-admin update-claim-expiry 2592000

# Production - multisig proposals (recommended)
crunch-admin --multisig <multisig-address> approve <new-coordinator-address>
crunch-admin --multisig <multisig-address> update-claim-expiry 2592000
```

### Protocol Configuration Updates
```bash
# Development/testing - direct execution
crunch-admin update-burn-margin-percentage 10
crunch-admin update-foundation-margin-percentage 5
crunch-admin update-claim-expiry 2592000

# Production - multisig proposals (recommended)
crunch-admin --multisig <multisig-address> update-burn-margin-percentage 10
crunch-admin --multisig <multisig-address> update-foundation-margin-percentage 5
crunch-admin --multisig <multisig-address> update-foundation-wallet <new-foundation-wallet>
crunch-admin --multisig <multisig-address> update-burn-wallet <new-burn-wallet>
crunch-admin --multisig <multisig-address> update-claim-expiry 2592000
```

### Admin Authority Transfer
```bash
# Development/testing - direct execution
crunch-admin propose-coordinator-authority <new-admin-pubkey>
crunch-admin accept-coordinator-authority  # signed by new admin

# Production - multisig workflow (recommended)
# Step 1: Current admin/multisig proposes new authority
crunch-admin --multisig <current-multisig-address> propose-coordinator-authority <new-admin-pubkey>

# Step 2: New admin accepts (direct execution, signed by new admin wallet)
crunch-admin accept-coordinator-authority
```

## Error Handling

Common errors and solutions:

- **"Foundation wallet or burn wallet is not provided"** - Ensure both wallet paths are specified in config
- **"Burn margin percentage or foundation margin percentage is too high"** - Check against protocol limits (max values defined in smart contract)
- **"Invalid burn/foundation margin percentage"** - Percentage values must be within allowed ranges (0-100)
- **"Only admin allowed"** - Verify the signing wallet has coordinator admin authority
- **"Only proposed admin can accept"** - Authority acceptance must be signed by the proposed new admin wallet
- **"No proposed admin"** - Must propose an admin first before accepting authority transfer
- **"Invalid wallet address"** - Ensure wallet addresses are valid Base58-encoded public keys
- **"Insufficient permissions"** - Verify admin wallet has required authority
- **"Network connection failed"** - Check network configuration and RPC endpoint

## Legacy Migration

Migrating from legacy admin CLI:

| Legacy Command | New Command |
|---|---|
| `ts-node ./cli/admin-cli.ts -n devnet -w admin.json -c createConfig <config>` | `crunch-admin create-config <config>` |
| `ts-node ./cli/admin-cli.ts -n devnet -w admin.json -c approve <addr>` | `crunch-admin approve <addr>` |
| `ts-node ./cli/admin-cli.ts -n devnet -w admin.json -c setup-margin-atas` | `crunch-admin setup-margin-atas` |