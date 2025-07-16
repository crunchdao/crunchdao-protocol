# Crunch CLI Documentation

The Crunch CLI (`@crunchdao/crunch-crunch`) provides comprehensive competition lifecycle management for the CrunchDAO Protocol. This includes creating competitions, managing participants, handling payouts, and checkpoint operations.

## Installation

```bash
npm install -g @crunchdao/crunch-crunch
```

## Usage

```bash
crunch-crunch <command> [options] [arguments]
```

## Global Options

All commands support these global options:

- `-n, --network <network>` - Solana network to use (localnet, devnet, mainnet)
- `-w, --wallet <wallet>` - Path to wallet keypair file
- `-l, --loglevel <loglevel>` - Log level for program output (debug, info, warn, error)
- `-c, --cruncher-fee-payer <path>` - Path to cruncher fee payer keypair file

## Core Commands

### `create`

Create a new competition (crunch).

**Usage:**
```bash
crunch-crunch create <name> <payoutAmount> <maxModelsPerCruncher>
```

**Arguments:**
- `name` - Name of the crunch
- `payoutAmount` - Payout amount in USDC
- `maxModelsPerCruncher` - Maximum models per cruncher

**Example:**
```bash
crunch-crunch create "Q4 2024 Trading Challenge" 10000 5
```

**Description:**
Creates a new competition with the specified parameters. The creator must be an approved coordinator.

---

### `start`

Start an existing competition.

**Usage:**
```bash
crunch-crunch start <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch to start

**Example:**
```bash
crunch-crunch start "Q4 2024 Trading Challenge"
```

**Description:**
Transitions a competition from "created" to "active" state, allowing participants to submit models and compete.

---

### `address`

Get the on-chain address of a competition.

**Usage:**
```bash
crunch-crunch address <name>
```

**Arguments:**
- `name` - Name of the crunch

**Example:**
```bash
crunch-crunch address "Q4 2024 Trading Challenge"
```

**Output:**
```
9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM
```

**Description:**
Returns the Solana public key address where the competition data is stored on-chain.

---

### `get`

Get complete crunch account details in JSON format.

**Usage:**
```bash
crunch-crunch get <name>
```

**Arguments:**
- `name` - Name of the crunch

**Example:**
```bash
crunch-crunch get "iris_classifier"
```

**Output:**
```json
{
  "name": "iris_classifier",
  "rewardVault": "FMu69kswA96mHMyvuqQvKZjnKGYeXG9evRxPor4RgK59",
  "state": {
    "created": {}
  },
  "lastCheckpointIndex": 0,
  "maxModelsPerCruncher": 1,
  "payoutAmount": 10000
}
```

**Description:**
Returns complete crunch account details from the blockchain. Returns 404 error if crunch doesn't exist, 400 error if name parameter is missing.

---

### `deposit-reward`

Deposit additional USDC rewards into a competition.

**Usage:**
```bash
crunch-crunch deposit-reward <crunchName> <amount>
```

**Arguments:**
- `crunchName` - Name of the crunch
- `amount` - Amount of USDC to deposit

**Example:**
```bash
crunch-crunch deposit-reward "Q4 2024 Trading Challenge" 5000
```

**Description:**
Deposits additional USDC into the competition's reward vault.

---

### `claim`

Claim open checkpoints for a competition.

**Usage:**
```bash
crunch-crunch claim <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-crunch claim "Q4 2024 Trading Challenge"
```

**Description:**
Claims prizes from all open checkpoints in the competition. Automatically processes all available checkpoints that the current cruncher is eligible to claim from.

---

### `end`

End a competition and finalize results.

**Usage:**
```bash
crunch-crunch end <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-crunch end "Q4 2024 Trading Challenge"
```

**Description:**
Transitions competition from "started" to "ended" state and prepares for final payout processing.

**Note:** After ending a crunch, you must run `margin payout` before the crunch can be fully finalized.

---

### `margin payout`

Process margin payouts for a competition.

**Usage:**
```bash
crunch-crunch margin payout <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-crunch margin payout "Q4 2024 Trading Challenge"
```

**Description:**
Distributes margin fees to foundation and burn wallets according to protocol configuration. This must be run after ending a crunch and before draining remaining funds.

**Prerequisites:** The crunch must be in "ended" state (run `end` command first).

---

### `drain`

Drain remaining USDC from a competition.

**Usage:**
```bash
crunch-crunch drain <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-crunch drain "Q4 2024 Trading Challenge"
```

**Description:**
Withdraws any remaining USDC from the competition vault back to the coordinator.

---

## Checkpoint Commands

Checkpoints manage the payout process for competitions. Checkpoints can be created and managed at any time during the competition lifecycle, including while the competition is actively running. Multiple checkpoints can exist for a single competition to handle interim payouts and final distributions.

### `checkpoint initialize`

Initialize a new payout checkpoint.

**Usage:**
```bash
crunch-crunch checkpoint initialize <crunchName> <prizeFileName> [--dryrun]
```

**Arguments:**
- `crunchName` - Name of the crunch
- `prizeFileName` - Prize file name

**Options:**
- `--dryrun` - Dry run mode

**Example:**
```bash
crunch-crunch checkpoint initialize "Q4 2024 Trading Challenge" prizes.json
```

**Prize File Format:**
```json
{"timestamp": 1840417288969, "prizeId": "482f2c19-d45b-4147-8950-9238c43c4fd8", "model": "model1", "prize": 23}
{"timestamp": 1840417288969, "prizeId": "fa1b7556-8a00-4c78-a182-df43bfdf0c63", "model": "model1", "prize": 3}
{"timestamp": 1840417288969, "model": "model2", "prize": 5}
```

**Prize File Fields:**
- `timestamp` - Unix timestamp in milliseconds (required)
- `model` - Model identifier receiving the prize (required)
- `prize` - Prize amount in USDC (required)
- `prizeId` - Unique identifier for the prize (optional)

**Description:**
Creates a new checkpoint with prize distribution data. Processes up to 15 prizes per batch. Can be run at any time during the competition, allowing for interim payouts or multiple distribution rounds throughout the competition lifecycle.

---

### `checkpoint get-current`

Get the current checkpoint information.

**Usage:**
```bash
crunch-crunch checkpoint get-current <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-crunch checkpoint get-current "Q4 2024 Trading Challenge"
```

**Output Example:**
```json
{
  "address": "8mKv...",
  "account": {
    "index": 1,
    "crunch": "9WzD...",
    "totalPrizes": 15,
    "processedPrizes": 15,
    "totalAmount": 5000,
    "bump": 254
  }
}
```

---

### `checkpoint get-address`

Get the address of a specific checkpoint.

**Usage:**
```bash
crunch-crunch checkpoint get-address <crunchName> <checkpointIndex>
```

**Arguments:**
- `crunchName` - Name of the crunch
- `checkpointIndex` - Checkpoint index

**Example:**
```bash
crunch-crunch checkpoint get-address "Q4 2024 Trading Challenge" 0
```

**Output:**
```
8mKvXwFY3L2RqUbN7oQ9Zt4BdGcPeJ5rAmNvH6qK9xWs
```

---

## Cruncher Commands

Manage competition participants (crunchers).

### `cruncher create`

Create a participant account.

**Usage:**
```bash
crunch-crunch cruncher create <name>
```

**Arguments:**
- `name` - Name of the cruncher

**Example:**
```bash
crunch-crunch cruncher create "DataScientist123"
```

**Description:**
Creates a new cruncher account for participating in competitions.

---

### `cruncher register`

Register as a cruncher for a specific competition.

**Usage:**
```bash
crunch-crunch cruncher register <crunchName> <cruncherName>
```

**Arguments:**
- `crunchName` - Name of the crunch
- `cruncherName` - Name of the cruncher

**Example:**
```bash
crunch-crunch cruncher register "Q4 2024 Trading Challenge" "DataScientist123"
```

**Description:**
Registers the current wallet as a cruncher for the specified competition with the given cruncher name.

---

### `cruncher get-address`

Get cruncher address.

**Usage:**
```bash
crunch-crunch cruncher get-address <name>
```

**Arguments:**
- `name` - Name of the cruncher

**Example:**
```bash
crunch-crunch cruncher get-address "DataScientist123"
```

**Description:**
Returns the on-chain address of the specified cruncher account.

---

### `cruncher get`

Get cruncher information.

**Usage:**
```bash
crunch-crunch cruncher get <walletAddress>
```

**Arguments:**
- `walletAddress` - Wallet address of the cruncher

**Example:**
```bash
crunch-crunch cruncher get "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"
```

**Description:**
Retrieves detailed information about a specific cruncher account.

---

### `cruncher list`

List crunchers in a competition.

**Usage:**
```bash
crunch-crunch cruncher list <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-crunch cruncher list "Q4 2024 Trading Challenge"
```

**Description:**
Lists all crunchers registered for the specified competition.

---

### `cruncher get-claim-record`

Get claim record for a cruncher in a competition.

**Usage:**
```bash
crunch-crunch cruncher get-claim-record <crunchName> <cruncherWalletAddress>
```

**Arguments:**
- `crunchName` - Name of the crunch
- `cruncherWalletAddress` - Wallet address of the cruncher

**Example:**
```bash
crunch-crunch cruncher get-claim-record "Q4 2024 Trading Challenge" "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"
```

**Output Example:**
```json
{
  "address": "8mKv...",
  "account": {
    "checkpointIndex": 2,
    "crunch": "9WzD...",
    "cruncher": "7nXp...",
    "bump": 254
  }
}
```

**Description:**
Retrieves the payout claim record for a specific cruncher in a competition, showing their current claiming status including the last checkpoint index they have claimed from.

---

### `cruncher get-claimable-checkpoints`

Get claimable checkpoints for the current wallet holder.

**Usage:**
```bash
crunch-crunch cruncher get-claimable-checkpoints <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-crunch cruncher get-claimable-checkpoints "Q4 2024 Trading Challenge"
```

**Output Example:**
```json
[
  {
    "amount": 1500,
    "currency": "USDC",
    "timestamp": 1640995200,
    "checkpointIndex": 3,
    "checkpointAddress": "8mKv...",
    "crunchAddress": "9WzD...",
    "crunchName": "Q4 2024 Trading Challenge"
  },
  {
    "amount": 2000,
    "currency": "USDC",
    "timestamp": 1641081600,
    "checkpointIndex": 4,
    "checkpointAddress": "7nXp...",
    "crunchAddress": "9WzD...",
    "crunchName": "Q4 2024 Trading Challenge"
  }
]
```

**Description:**
Retrieves all claimable checkpoints for the current wallet holder in a specific competition, showing checkpoint details including amounts, timestamps, and indices. This helps users see what prizes they can claim.

---

## Model Commands

Manage model submissions for competitions.

### `model add`

Submit a model to a competition.

**Usage:**
```bash
crunch-crunch model add <crunchName> <modelId> <submissionId> <resourceId> <hardwareType> <desiredState> [--skip-signature]
```

**Arguments:**
- `crunchName` - Name of the crunch
- `modelId` - Model ID
- `submissionId` - Submission ID
- `resourceId` - Resource ID
- `hardwareType` - Hardware type
- `desiredState` - Desired state

**Options:**
- `--skip-signature` - Skip model signing

**Example:**
```bash
crunch-crunch model add "Q4 2024 Trading Challenge" "model_v1" "sub_001" "res_001" "GPU" "RUNNING"
crunch-crunch model add "Q4 2024 Trading Challenge" "model_v1" "sub_001" "res_001" "GPU" "RUNNING" --skip-signature
```

**Description:**
Submits a new model to the specified competition with execution requirements.

---

### `model update`

Update model results.

**Usage:**
```bash
crunch-crunch model update <crunchName> <modelId> <updateData> [--skip-signature]
```

**Arguments:**
- `crunchName` - Name of the crunch
- `modelId` - Model ID
- `updateData` - Update data as JSON string

**Options:**
- `--skip-signature` - Skip model signing

**Example:**
```bash
crunch-crunch model update "Q4 2024 Trading Challenge" "model_v1" '{"accuracy": 0.95}'
crunch-crunch model update "Q4 2024 Trading Challenge" "model_v1" '{"accuracy": 0.95}' --skip-signature
```

**Description:**
Updates the results or metadata for an existing model submission.

---

### `model get`

Get model information.

**Usage:**
```bash
crunch-crunch model get <modelId>
```

**Arguments:**
- `modelId` - Model ID

**Example:**
```bash
crunch-crunch model get "model_v1"
```

**Description:**
Retrieves detailed information about a specific model.

---

### `model get-crunch-models`

Get all models for a competition.

**Usage:**
```bash
crunch-crunch model get-crunch-models <crunchName>
```

**Arguments:**
- `crunchName` - Name of the crunch

**Example:**
```bash
crunch-crunch model get-crunch-models "Q4 2024 Trading Challenge"
```

**Description:**
Retrieves all models submitted to the specified competition.

---

## Configuration Commands

Manage CLI global configuration.

### `config show`

Show current configuration.

**Usage:**
```bash
crunch-crunch config show
```

**Example:**
```bash
crunch-crunch config show
```

**Output Example:**
```json
{
  "network": "devnet",
  "wallet": "/path/to/keypair.json",
  "loglevel": "info"
}
```

**Description:**
Displays the current CLI configuration settings.

---

### `config set`

Set configuration value.

**Usage:**
```bash
crunch-crunch config set <key> <value>
```

**Arguments:**
- `key` - Configuration key (network, wallet, loglevel, cruncherFeePayer)
- `value` - Configuration value

**Examples:**
```bash
# Set network to devnet
crunch-crunch config set network devnet

# Set wallet path
crunch-crunch config set wallet /path/to/keypair.json

# Set log level
crunch-crunch config set loglevel debug

# Set cruncher fee payer keypair path
crunch-crunch config set cruncherFeePayer /path/to/deploy-keypair.json
```

**Description:**
Sets a specific configuration key to the provided value.

---

### `config use-profile`

Switch to a configuration profile.

**Usage:**
```bash
crunch-crunch config use-profile <profile>
```

**Arguments:**
- `profile` - Profile name

**Example:**
```bash
crunch-crunch config use-profile devnet
```

**Description:**
Switches to the specified configuration profile.

---

### `config list-profiles`

List available configuration profiles.

**Usage:**
```bash
crunch-crunch config list-profiles
```

**Example:**
```bash
crunch-crunch config list-profiles
```

**Description:**
Lists all available configuration profiles.

---

### `config init`

Initialize configuration file with defaults.

**Usage:**
```bash
crunch-crunch config init
```

**Example:**
```bash
crunch-crunch config init
```

**Description:**
Creates initial configuration file at ~/.crunch/config.json with default settings.

---

## Common Workflows

### Complete Competition Lifecycle

1. **Create competition:**
   ```bash
   crunch-crunch create "My Competition" 10000 5
   ```

2. **Start competition:**
   ```bash
   crunch-crunch start "My Competition"
   ```

3. **Allow participants to register and submit models** (external process)

4. **Create interim checkpoints** (optional, can be done multiple times):
   ```bash
   crunch-crunch checkpoint initialize "My Competition" interim_prizes.json
   ```

5. **End competition:**
   ```bash
   crunch-crunch end "My Competition"
   ```

6. **Process margins:**
   ```bash
   crunch-crunch margin payout "My Competition"
   ```

7. **Initialize final payout:**
   ```bash
   crunch-crunch checkpoint initialize "My Competition" final_prizes.json
   ```

8. **Drain remaining funds:**
   ```bash
   crunch-crunch drain "My Competition"
   ```

### Managing Participants

```bash
# Create participant account
crunch-crunch cruncher create "Participant1"

# Register for competition
crunch-crunch cruncher register "My Competition" "Participant1"

# Submit model
crunch-crunch model add "My Competition" "model1" "sub1" "res1" "GPU" "RUNNING"

# Check model status
crunch-crunch model get "model1"
```

### Configuration Setup

```bash
# Initialize configuration
crunch-crunch config init

# Set network to devnet
crunch-crunch config set network devnet

# Set wallet path
crunch-crunch config set wallet ~/.config/solana/id.json

# Verify configuration
crunch-crunch config show
```

### Managing Checkpoints

Checkpoints can be created throughout the competition lifecycle:

```bash
# Create interim checkpoint during active competition
crunch-crunch checkpoint initialize "My Competition" week1_prizes.json

# Check current checkpoint status
crunch-crunch checkpoint get-current "My Competition"

# Create another checkpoint later
crunch-crunch checkpoint initialize "My Competition" week2_prizes.json

# Get specific checkpoint address
crunch-crunch checkpoint get-address "My Competition" 0

# Create final checkpoint after competition ends
crunch-crunch checkpoint initialize "My Competition" final_prizes.json
```

**Key Points:**
- Checkpoints can be created while the competition is running
- Multiple checkpoints can exist for a single competition
- Each checkpoint gets an incremental index (0, 1, 2, etc.)
- Useful for interim payouts, bonuses, or phased distributions

## Error Handling

Common errors and solutions:

- **"Competition name already exists"** - Use a unique competition name
- **"Coordinator not approved"** - Ensure coordinator approval before creating competitions
- **"Insufficient USDC balance"** - Check USDC balance for deposits and payouts
- **"Invalid prize file format"** - Verify JSON format and required fields
- **"Invalid checkpoint index"** - Use `checkpoint get-current` to verify existing checkpoint indices
- **"Configuration file not found"** - Run `crunch-crunch config init` to create initial configuration

## Command Reference Summary

| Command Category | Commands |
|---|---|
| **Core** | create, start, address, get, deposit-reward, claim, end, margin payout, drain |
| **Checkpoint** | checkpoint initialize, checkpoint get-current, checkpoint get-address |
| **Cruncher** | cruncher create, cruncher register, cruncher get-address, cruncher get, cruncher list, cruncher get-claim-record, cruncher get-claimable-checkpoints |
| **Model** | model add, model update, model get, model get-crunch-models |
| **Configuration** | config show, config set, config use-profile, config list-profiles, config init |

## Input Consistency Note

All commands that interact with competitions consistently use **crunch names** (human-readable strings) rather than addresses. The CLI automatically resolves names to on-chain addresses internally, providing a user-friendly interface while maintaining compatibility with the underlying Solana programs.