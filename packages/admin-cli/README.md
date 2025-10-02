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

- `-u, --url <URL_OR_MONIKER>` - RPC URL or network moniker (mainnet-beta/m, devnet/d, testnet/t, localhost/l)
- `-w, --wallet <wallet>` - Path to wallet keypair file
- `-l, --loglevel <level>` - Log level (debug, info, warn, error)
- `-m, --multisig <address>` - Squads multisig address for admin operations

### Network Configuration

**Using Network Monikers (Recommended):**
```bash
# Mainnet operations
crunch-admin --url mainnet list-coordinators
crunch-admin --url m list-coordinators  # Short form

# Devnet operations  
crunch-admin --url devnet update-burn-margin-percentage 10
crunch-admin --url d update-burn-margin-percentage 10  # Short form

# Local development
crunch-admin --url localhost approve <coordinator>
crunch-admin --url l approve <coordinator>  # Short form
```

**Using Custom RPC URLs:**
```bash
# Custom RPC endpoints (Helius, QuickNode, etc.)
crunch-admin --url https://mainnet.helius-rpc.com/?api-key=YOUR_KEY list-coordinators
crunch-admin --url https://api.mainnet-beta.solana.com list-coordinators
```

**Configuration Priority:**
1. CLI parameter (`--url`) - highest priority
2. Configuration file URL setting
3. Active profile URL setting  
4. Default (localhost) - lowest priority

### Multisig Operations

When the `--multisig` parameter is provided, commands will create multisig proposals instead of executing directly. This is the recommended approach for production environments.

**Direct Execution (Development/Testing):**
```bash
crunch-admin -u devnet update-burn-margin-percentage 10
```

**Multisig Proposal (Production):**
```bash
crunch-admin -u mainnet --multisig 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM update-burn-margin-percentage 10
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
crunch-admin -u devnet approve 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM

# Production (multisig proposal)
crunch-admin -u mainnet -m <multisig-address> approve 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM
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
crunch-admin -u devnet setup-margin-atas

# Production (multisig proposal)
crunch-admin -u mainnet -m <multisig-address> setup-margin-atas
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

**Examples:**
```bash
# Development/testing (direct execution)
crunch-admin --url devnet update-claim-expiry 2592000

# Production (multisig proposal)
crunch-admin --url mainnet --multisig <multisig-address> update-claim-expiry 2592000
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

**Examples:**
```bash
# Development/testing (direct execution)
crunch-admin --url devnet update-burn-margin-percentage 10

# Production (multisig proposal)
crunch-admin --url mainnet --multisig <multisig-address> update-burn-margin-percentage 10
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

**Examples:**
```bash
# Development/testing (direct execution)
crunch-admin --url devnet update-foundation-margin-percentage 5

# Production (multisig proposal)
crunch-admin --url mainnet --multisig <multisig-address> update-foundation-margin-percentage 5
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
crunch-admin --url devnet update-foundation-wallet 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM

# Production (multisig proposal)
crunch-admin --url mainnet --multisig <multisig-address> update-foundation-wallet 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM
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
crunch-admin --url devnet update-burn-wallet 11111111111111111111111111111112

# Production (multisig proposal)
crunch-admin --url mainnet --multisig <multisig-address> update-burn-wallet 11111111111111111111111111111112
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
crunch-admin --url devnet propose-coordinator-authority 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM

# Production (multisig proposal)
crunch-admin --url mainnet --multisig <multisig-address> propose-coordinator-authority 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM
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

**Examples:**
```bash
# Development/testing
crunch-admin --url devnet accept-coordinator-authority

# Production
crunch-admin --url mainnet accept-coordinator-authority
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

**Examples:**
```bash
# Development/testing
crunch-admin --url devnet list-coordinators

# Production
crunch-admin --url mainnet list-coordinators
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

**Available Commands:**
```bash
crunch-admin config show                    # Display current configuration
crunch-admin config set <key> <value>      # Set configuration value
crunch-admin config use-profile <profile>  # Switch to configuration profile
crunch-admin config list-profiles          # List available profiles
crunch-admin config save-profile <profile> # Save current settings as profile
crunch-admin config init                   # Initialize configuration file
```

**Configuration Examples:**
```bash
# Set default RPC URL (avoids specifying --url each time)
crunch-admin config set url devnet
crunch-admin config set url https://mainnet.helius-rpc.com/?api-key=YOUR_KEY

# Set default wallet
crunch-admin config set wallet ~/.config/solana/admin.json

# Set log level
crunch-admin config set loglevel info

# Show current configuration
crunch-admin config show

# Switch to devnet profile
crunch-admin config use-profile devnet

# Switch to mainnet admin profile with multisig
crunch-admin config use-profile m-admin

# List available profiles
crunch-admin config list-profiles

# Save current configuration as a new profile
crunch-admin config save-profile production
```

## Configuration File

The Admin CLI uses a global configuration file at `~/.crunch/config.json`:

```json
{
  "url": "https://mainnet.helius-rpc.com/?api-key=YOUR_KEY",
  "wallet": "/Users/you/.config/solana/admin.json",
  "loglevel": "info",
  "profiles": {
    "devnet": {
      "wallet": "/Users/you/.config/solana/devnet-admin.json",
      "url": "https://devnet.helius-rpc.com/?api-key=YOUR_KEY"
    },
    "m-admin": {
      "wallet": "/Users/you/.config/solana/admin.json",
      "url": "https://mainnet.helius-rpc.com/?api-key=YOUR_KEY",
      "multisigAddress": "GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg"
    },
    "local-dev": {
      "wallet": "./accounts/admin-keypair.json",
      "url": "localhost"
    }
  }
}
```

### Configuration Profiles

Profiles allow you to quickly switch between different environments:

```bash
# Switch to devnet for testing
crunch-admin config use-profile devnet
crunch-admin list-coordinators  # Uses devnet settings

# Switch to mainnet admin with multisig for production
crunch-admin config use-profile m-admin  
crunch-admin update-burn-margin-percentage 10  # Proposes to multisig

# Override profile with CLI parameter
crunch-admin config use-profile devnet
crunch-admin --url mainnet list-coordinators  # Uses mainnet despite devnet profile

# Save current settings as a profile for quick switching
crunch-admin config set url mainnet
crunch-admin config set multisigAddress GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg
crunch-admin config save-profile production-multisig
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
crunch-admin --url devnet create-config '<config-json>'

# 2. Setup margin accounts
crunch-admin --url devnet setup-margin-atas

# 3. Approve initial coordinators
crunch-admin --url devnet approve <coordinator1>
crunch-admin --url devnet approve <coordinator2>

# Production - multisig workflow (recommended)
# 1. Create coordinator configuration
crunch-admin --url mainnet --multisig <multisig-address> create-config '<config-json>'

# 2. Setup margin accounts
crunch-admin --url mainnet --multisig <multisig-address> setup-margin-atas

# 3. Approve coordinators
crunch-admin --url mainnet --multisig <multisig-address> approve <coordinator1>
```

### Coordinator Management
```bash
# Development/testing - direct execution
crunch-admin --url devnet approve <new-coordinator-address>
crunch-admin --url devnet update-claim-expiry 2592000

# Production - multisig proposals (recommended)
crunch-admin --url mainnet --multisig <multisig-address> approve <new-coordinator-address>
crunch-admin --url mainnet --multisig <multisig-address> update-claim-expiry 2592000
```

### Protocol Configuration Updates
```bash
# Development/testing - direct execution
crunch-admin --url devnet update-burn-margin-percentage 10
crunch-admin --url devnet update-foundation-margin-percentage 5
crunch-admin --url devnet update-claim-expiry 2592000

# Production - multisig proposals (recommended)
crunch-admin --url mainnet --multisig <multisig-address> update-burn-margin-percentage 10
crunch-admin --url mainnet --multisig <multisig-address> update-foundation-margin-percentage 5
crunch-admin --url mainnet --multisig <multisig-address> update-foundation-wallet <new-foundation-wallet>
crunch-admin --url mainnet --multisig <multisig-address> update-burn-wallet <new-burn-wallet>
crunch-admin --url mainnet --multisig <multisig-address> update-claim-expiry 2592000
```

### Admin Authority Transfer
```bash
# Development/testing - direct execution
crunch-admin --url devnet propose-coordinator-authority <new-admin-pubkey>
crunch-admin --url devnet accept-coordinator-authority  # signed by new admin

# Production - multisig workflow (recommended)
# Step 1: Current admin/multisig proposes new authority
crunch-admin --url mainnet --multisig <current-multisig-address> propose-coordinator-authority <new-admin-pubkey>

# Step 2: New admin accepts (direct execution, signed by new admin wallet)
crunch-admin --url mainnet accept-coordinator-authority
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