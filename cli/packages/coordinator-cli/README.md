# Coordinator CLI Documentation

The Coordinator CLI (`@crunchdao/coordinator-cli`) provides competition management operations for the CrunchDAO Protocol. This includes coordinator registration, competition lifecycle management (creating, starting, ending competitions), reward distribution, and checkpoint operations.

For participant operations (cruncher registration, model submission, claiming rewards), see [`@crunchdao/cruncher-cli`](../cruncher-cli/README.md).

## Installation

```bash
npm install -g @crunchdao/coordinator-cli
```

## Usage

```bash
crunch-coordinator <command> [options] [arguments]
crunch-coordinator crunch <subcommand> [options] [arguments]
```

## Global Options

All commands support these global options:

- `-n, --network <network>` - Solana network (localnet, devnet, mainnet)
- `-w, --wallet <wallet>` - Path to wallet keypair file
- `-l, --loglevel <level>` - Log level (debug, info, warn, error)
- `-m, --multisig <address>` - Squads multisig address for coordinator operations

## Multisig Operations

When the `--multisig` parameter is provided, commands will create multisig proposals instead of executing directly. This is the recommended approach for production environments where coordinator operations need approval from multiple parties.

### Multisig-Compatible Commands

The following critical operations support multisig proposals:

- `register` - Register new coordinators
- `crunch create` - Create new competitions
- `crunch start` - Start competitions  
- `crunch end` - End competitions
- `crunch deposit-reward` - Deposit USDC rewards
- `crunch drain` - Drain remaining USDC

### Usage Examples

**Direct execution** (current behavior):
```bash
crunch-coordinator crunch create "AI Competition" 1000 2
```

**Multisig proposal mode**:
```bash
crunch-coordinator --multisig 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM crunch create "AI Competition" 1000 2
```

### Multisig Workflow

1. **Create Proposal**: Use any multisig-compatible command with `--multisig` parameter
2. **Review Proposal**: Navigate to the provided Squads dashboard URL
3. **Approve Proposal**: Other multisig members approve the transaction
4. **Execute**: Transaction executes automatically when threshold is reached

### Benefits

- **Security**: Critical operations require multiple approvals
- **Automation**: Proposal creation can be automated while maintaining security
- **Audit Trail**: All operations tracked through Squads interface
- **Flexibility**: Same commands work for both direct execution and multisig proposals

## Coordinator Management Commands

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

Get coordinator details by owner address.

**Usage:**
```bash
crunch-coordinator get [owner]
```

**Arguments:**
- `owner` - Owner address of the coordinator (optional, defaults to current wallet)

**Examples:**
```bash
# Get coordinator details for a specific address
crunch-coordinator get "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"

# Get coordinator details for current wallet
crunch-coordinator get
```

**Description:**
Retrieves detailed information about a coordinator including registration status and metadata.

---

### `get-config`

Get coordinator configuration from the protocol.

**Usage:**
```bash
crunch-coordinator get-config
```

**Example:**
```bash
crunch-coordinator get-config
```

**Description:**
Displays the current coordinator configuration including protocol parameters and settings.

---

## Competition Management Commands

All competition management commands are grouped under the `crunch` subcommand:

### `crunch create`

Create a new competition (crunch).

**Usage:**
```bash
crunch-coordinator crunch create <name> [payoutAmount] [maxModelsPerCruncher]
```

**Arguments:**
- `name` - Name of the crunch
- `payoutAmount` - Payout amount in USDC (default: 10)
- `maxModelsPerCruncher` - Maximum models per cruncher (default: 2)

**Example:**
```bash
# Direct execution
crunch-coordinator crunch create "Q4 2024 Trading Challenge" 10000 5

# Multisig proposal
crunch-coordinator --multisig <multisig-address> crunch create "Q4 2024 Trading Challenge" 10000 5
```

**Description:**
Creates a new competition with the specified parameters. The creator must be an approved coordinator.

**Requirements:**
- Must be an approved coordinator
- Competition name must be unique
- Must have sufficient SOL for account creation

---

### `crunch start`

Start a competition.

**Usage:**
```bash
crunch-coordinator crunch start <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch to start

**Example:**
```bash
crunch-coordinator crunch start "Q4 2024 Trading Challenge"
```

**Description:**
Transitions a competition from created state to active state, allowing crunchers to register and submit models.

**Requirements:**
- Competition must be in created state
- Must be the coordinator who created the competition

---

### `crunch address`

Get the account address for a competition.

**Usage:**
```bash
crunch-coordinator crunch address <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-coordinator crunch address "Q4 2024 Trading Challenge"
```

**Description:**
Returns the Solana public key address of the specified competition account.

---

### `crunch get`

Get detailed information about a competition.

**Usage:**
```bash
crunch-coordinator crunch get <name>
```

**Arguments:**
- `name` - Name of the crunch

**Example:**
```bash
crunch-coordinator crunch get "Q4 2024 Trading Challenge"
```

**Description:**
Retrieves comprehensive information about a competition including its state, configuration, participants, and financial details.

---

### `crunch end`

End a competition.

**Usage:**
```bash
crunch-coordinator crunch end <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch to end

**Example:**
```bash
crunch-coordinator crunch end "Q4 2024 Trading Challenge"
```

**Description:**
Transitions a competition to ended state, preventing new registrations and model submissions.

**Requirements:**
- Competition must be in active state
- Must be the coordinator who created the competition

---

## Reward and Financial Management

### `crunch deposit-reward`

Deposit reward USDC to a competition.

**Usage:**
```bash
crunch-coordinator crunch deposit-reward <crunchName> <amount>
```

**Arguments:**
- `crunchName` - Name of the crunch
- `amount` - Amount in USDC to deposit

**Example:**
```bash
crunch-coordinator crunch deposit-reward "Q4 2024 Trading Challenge" 5000
```

**Description:**
Deposits USDC tokens to fund the reward pool for the specified competition.

**Requirements:**
- Must have sufficient USDC balance
- Competition must exist

---

### `crunch margin`

Execute margin payout for a competition.

**Usage:**
```bash
crunch-coordinator crunch margin <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-coordinator crunch margin "Q4 2024 Trading Challenge"
```

**Description:**
Processes margin-based payouts for competition participants based on their performance.

---

### `crunch drain`

Drain USDC from a competition.

**Usage:**
```bash
crunch-coordinator crunch drain <crunchName> [--show-solscan]
```

**Arguments:**
- `crunchName` - Name of the crunch

**Options:**
- `--show-solscan` - Show Solscan links for transactions

**Example:**
```bash
crunch-coordinator crunch drain "Q4 2024 Trading Challenge" --show-solscan
```

**Description:**
Withdraws remaining USDC from a competition's reward pool back to the coordinator.

---

## Checkpoint Management

### `crunch checkpoint-create`

Create a checkpoint for payout distribution.

**Usage:**
```bash
crunch-coordinator crunch checkpoint-create <crunchName> <prizeFileName> [--dryrun]
```

**Arguments:**
- `crunchName` - Name of the crunch
- `prizeFileName` - Path to prize JSON file containing payout distribution

**Options:**
- `--dryrun` - Perform a dry run without executing transactions

**Example:**
```bash
crunch-coordinator crunch checkpoint-create "Q4 2024 Trading Challenge" "./prizes.json"
```

**Prize File Format:**
```json
{"timestamp": 1840417288969, "model": "model_1", "prize": 456.78}
{"timestamp": 1840417288969, "model": "model_2", "prize": 412.34}
{"timestamp": 1840417288969, "model": "model_3", "prize": 130.88}
```

**Description:**
Creates a new checkpoint with specified prize distribution, enabling participants to claim their rewards.

---

### `crunch checkpoint-get-current`

Get the current checkpoint information.

**Usage:**
```bash
crunch-coordinator crunch checkpoint-get-current <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-coordinator crunch checkpoint-get-current "Q4 2024 Trading Challenge"
```

**Description:**
Retrieves information about the current active checkpoint including total amount and distribution details.

---

### `crunch checkpoint-get-address`

Get the address of a specific checkpoint.

**Usage:**
```bash
crunch-coordinator crunch checkpoint-get-address <crunchName> <checkpointIndex>
```

**Arguments:**
- `crunchName` - Name of the crunch
- `checkpointIndex` - Index of the checkpoint

**Example:**
```bash
crunch-coordinator crunch checkpoint-get-address "Q4 2024 Trading Challenge" 1
```

**Description:**
Returns the Solana public key address of the specified checkpoint account.

---

## Configuration

The CLI uses a configuration system for managing settings. Use the `config` commands to manage your configuration:

```bash
# Set configuration values
crunch-coordinator config set <key> <value>

# Show current configuration
crunch-coordinator config show

# Use a specific profile
crunch-coordinator config use-profile <profile>
```

### Configuration Options

- `network` (string) - Solana network (localnet, devnet, mainnet)
- `wallet` (string) - Path to wallet keypair file
- `loglevel` (string) - Log level (debug, info, warn, error)

### Default Configuration

```json
{
  "network": "localnet",
  "wallet": "./accounts/coordinator.json",
  "loglevel": "info"
}
```

## Command Reference Summary

| Category | Command | Description |
|----------|---------|-------------|
| **Coordinator Management** | `register` | Register as a coordinator |
| | `get` | Get coordinator details |
| | `get-config` | Get coordinator configuration |
| **Competition Lifecycle** | `crunch create` | Create a new competition |
| | `crunch start` | Start a competition |
| | `crunch address` | Get competition address |
| | `crunch get` | Get competition details |
| | `crunch end` | End a competition |
| **Financial Management** | `crunch deposit-reward` | Deposit USDC rewards |
| | `crunch margin` | Execute margin payout |
| | `crunch drain` | Withdraw remaining USDC |
| **Checkpoint Management** | `crunch checkpoint-create` | Create reward checkpoint |
| | `crunch checkpoint-get-current` | Get current checkpoint |
| | `crunch checkpoint-get-address` | Get checkpoint address |
| **Configuration** | `config` | Configuration management |

## Competition Workflow

1. **Setup**: Register as coordinator using `register`
2. **Create**: Create competition using `crunch create`
3. **Fund**: Deposit rewards using `crunch deposit-reward`
4. **Launch**: Start competition using `crunch start`
5. **Monitor**: Check status using `crunch get`
6. **Distribute**: Create checkpoints using `crunch checkpoint-create`
7. **Complete**: End competition using `crunch end`
8. **Cleanup**: Drain remaining funds using `crunch drain`

## Related Packages

- [`@crunchdao/cruncher-cli`](../cruncher-cli/README.md) - Participant operations (cruncher registration, model submission, claiming rewards)
- [`@crunchdao/admin-cli`](../admin-cli/README.md) - Administrative operations

## Production Recommendations

### Security Best Practices

1. **Multisig Required**: For production deployments, always use multisig protection for critical operations:
   ```bash
   crunch-coordinator --multisig <multisig-address> crunch create "Production Competition" 50000 3
   ```

2. **Test First**: Always test operations on devnet before executing on mainnet:
   ```bash
   crunch-coordinator --network devnet crunch create "Test Competition" 100 2
   ```

3. **Validate Parameters**: Double-check competition parameters before creation, especially payout amounts

### Operational Workflow

1. **Development**: Test operations with direct execution on devnet
2. **Staging**: Validate operations with multisig on devnet  
3. **Production**: Execute operations with multisig on mainnet

### Example Production Commands

```bash
# Register coordinator via multisig
crunch-coordinator --multisig <multisig-address> register "Production Coordinator"

# Create competition via multisig
crunch-coordinator --multisig <multisig-address> crunch create "Monthly AI Challenge" 25000 5

# Start competition via multisig
crunch-coordinator --multisig <multisig-address> crunch start "Monthly AI Challenge"
```

## Support

For issues and questions, please refer to the main repository documentation or create an issue in the project repository.