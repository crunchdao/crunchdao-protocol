# Crunch CLI Documentation

The Crunch CLI (`@crunchdao/crunch-cli`) provides comprehensive competition lifecycle management for the CrunchDAO Protocol. This includes creating competitions, managing participants, handling payouts, and checkpoint operations.

## Installation

```bash
npm install -g @crunchdao/crunch-cli
```

## Usage

```bash
crunch-crunch <command> [options] [arguments]
```

## Global Options

All commands support these global options:

- `-n, --network <network>` - Solana network (localnet, devnet, mainnet)
- `-w, --wallet <wallet>` - Path to wallet keypair file
- `-l, --loglevel <level>` - Log level (debug, info, warn, error)
- `-d, --dryrun` - Execute in dry-run mode (no actual transactions)
- `-s, --solscan` - Show Solscan links for transactions and accounts

## Commands

### `create`

Create a new competition (crunch).

**Usage:**
```bash
crunch-crunch create <name> <payout_amount> <max_models>
```

**Arguments:**
- `name` - Unique name for the competition
- `payout_amount` - Total payout amount in USDC
- `max_models` - Maximum number of models per participant

**Example:**
```bash
crunch-crunch create "Q4 2024 Trading Challenge" 10000 5
```

**Description:**
Creates a new competition with the specified parameters. The creator must be an approved coordinator.

**Requirements:**
- Coordinator must be approved by protocol admins
- Competition name must be unique
- Sufficient USDC for initial funding

---

### `start`

Start an existing competition.

**Usage:**
```bash
crunch-crunch start <crunch_name>
```

**Arguments:**
- `crunch_name` - Name of the competition to start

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
- `name` - Name of the competition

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

## Checkpoint Commands

Checkpoints manage the payout process for competitions.

### `checkpoint initialize`

Initialize a new payout checkpoint.

**Usage:**
```bash
crunch-crunch checkpoint initialize <crunch_name> <prize_file> [--dryrun]
```

**Arguments:**
- `crunch_name` - Name of the competition
- `prize_file` - Path to JSON file containing prize distribution

**Example:**
```bash
crunch-crunch checkpoint initialize "Q4 2024 Trading Challenge" prizes.json
```

**Prize File Format:**
```json
{"participant": "address1", "amount": 1000, "rank": 1}
{"participant": "address2", "amount": 500, "rank": 2}
{"participant": "address3", "amount": 250, "rank": 3}
```

**Description:**
Creates a new checkpoint with prize distribution data. Processes up to 15 prizes per batch.

---

### `checkpoint current`

Get the current checkpoint information.

**Usage:**
```bash
crunch-crunch checkpoint current <crunch_name>
```

**Arguments:**
- `crunch_name` - Name of the competition

**Example:**
```bash
crunch-crunch checkpoint current "Q4 2024 Trading Challenge"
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

### `checkpoint address`

Get the address of a specific checkpoint.

**Usage:**
```bash
crunch-crunch checkpoint address <crunch_name> <checkpoint_index>
```

**Arguments:**
- `crunch_name` - Name of the competition
- `checkpoint_index` - Index of the checkpoint (starting from 0)

**Example:**
```bash
crunch-crunch checkpoint address "Q4 2024 Trading Challenge" 0
```

**Output:**
```
8mKvXwFY3L2RqUbN7oQ9Zt4BdGcPeJ5rAmNvH6qK9xWs
```

---

## Advanced Commands

### `end-crunch`

End a competition and finalize results.

**Usage:**
```bash
crunch-crunch end-crunch <crunch_name>
```

**Arguments:**
- `crunch_name` - Name of the competition to end

**Example:**
```bash
crunch-crunch end-crunch "Q4 2024 Trading Challenge"
```

**Description:**
Transitions competition to "ended" state and prepares for final payout processing.

---

### `deposit-reward`

Deposit additional USDC rewards into a competition.

**Usage:**
```bash
crunch-crunch deposit-reward <crunch_address> <amount>
```

**Arguments:**
- `crunch_address` - On-chain address of the competition
- `amount` - Amount of USDC to deposit

**Example:**
```bash
crunch-crunch deposit-reward 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM 5000
```

---

### `payout-margin`

Process margin payouts for a competition.

**Usage:**
```bash
crunch-crunch payout-margin <crunch_name>
```

**Arguments:**
- `crunch_name` - Name of the competition

**Example:**
```bash
crunch-crunch payout-margin "Q4 2024 Trading Challenge"
```

**Description:**
Distributes margin fees to foundation and burn wallets according to protocol configuration.

---

### `drain-usdc`

Drain remaining USDC from a competition.

**Usage:**
```bash
crunch-crunch drain-usdc <crunch_name>
```

**Arguments:**
- `crunch_name` - Name of the competition

**Example:**
```bash
crunch-crunch drain-usdc "Q4 2024 Trading Challenge"
```

**Description:**
Withdraws any remaining USDC from the competition vault back to the coordinator.

---

## Participant Management Commands

### `create-cruncher`

Create a participant account.

**Usage:**
```bash
crunch-crunch create-cruncher <name>
```

**Arguments:**
- `name` - Name for the participant

**Example:**
```bash
crunch-crunch create-cruncher "DataScientist123"
```

---

### `register-cruncher`

Register a participant for a specific competition.

**Usage:**
```bash
crunch-crunch register-cruncher <crunch_name> <cruncher_name>
```

**Arguments:**
- `crunch_name` - Name of the competition
- `cruncher_name` - Name of the participant

**Example:**
```bash
crunch-crunch register-cruncher "Q4 2024 Trading Challenge" "DataScientist123"
```

---

### `add-model`

Submit a model to a competition.

**Usage:**
```bash
crunch-crunch add-model <crunch_name> <model_id> <submission_id> <resource_id> <hardware_type> <desired_state>
```

**Arguments:**
- `crunch_name` - Name of the competition
- `model_id` - Unique identifier for the model
- `submission_id` - Submission identifier
- `resource_id` - Resource identifier for execution
- `hardware_type` - Hardware requirements (CPU, GPU, etc.)
- `desired_state` - Desired execution state

**Example:**
```bash
crunch-crunch add-model "Q4 2024 Trading Challenge" "model_v1" "sub_001" "res_001" "GPU" "RUNNING"
```

---

## Configuration

### `config`

Manage global CLI configuration.

**Usage:**
```bash
crunch-crunch config [options]
```

**Options:**
- `--set <key> <value>` - Set a configuration value
- `--show` - Display current configuration  
- `--use-profile <profile>` - Switch to a configuration profile

**Examples:**
```bash
# Set network to devnet
crunch-crunch config --set network devnet

# Show current configuration
crunch-crunch config --show
```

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

3. **Allow participants to submit models** (external process)

4. **End competition:**
   ```bash
   crunch-crunch end-crunch "My Competition"
   ```

5. **Initialize payout:**
   ```bash
   crunch-crunch checkpoint initialize "My Competition" prizes.json
   ```

6. **Process margins:**
   ```bash
   crunch-crunch payout-margin "My Competition"
   ```

### Managing Participants

```bash
# Create participant account
crunch-crunch create-cruncher "Participant1"

# Register for competition
crunch-crunch register-cruncher "My Competition" "Participant1"

# Submit model
crunch-crunch add-model "My Competition" "model1" "sub1" "res1" "GPU" "RUNNING"
```

## Error Handling

Common errors and solutions:

- **"Competition name already exists"** - Use a unique competition name
- **"Coordinator not approved"** - Ensure coordinator approval before creating competitions
- **"Insufficient USDC balance"** - Check USDC balance for deposits and payouts
- **"Invalid prize file format"** - Verify JSON format and required fields
- **"Checkpoint already exists"** - Check current checkpoint status before initializing

## Dry Run Mode

Use `--dryrun` flag to test commands without executing transactions:

```bash
crunch-crunch checkpoint initialize "My Competition" prizes.json --dryrun
```

## Solscan Integration

Use `--solscan` flag to get Solscan links for transactions:

```bash
crunch-crunch drain-usdc "My Competition" --solscan
```

## Legacy Migration

Migrating from legacy crunch CLI:

| Legacy Command | New Command |
|---|---|
| `ts-node ./cli/crunch-cli.ts -c create-crunch <name> 1000 5` | `crunch-crunch create <name> 1000 5` |
| `ts-node ./cli/crunch-cli.ts -c start-crunch <name>` | `crunch-crunch start <name>` |
| `ts-node ./cli/crunch-cli.ts -c checkpoint-initialize <name> prizes.json` | `crunch-crunch checkpoint initialize <name> prizes.json` |