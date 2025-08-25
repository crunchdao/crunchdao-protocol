# Accounts Directory

This directory contains various keypairs and scripts for managing CrunchDAO accounts.

## Create Cruncher Script

The `create-cruncher.sh` script automates the process of creating, funding, and registering a new cruncher.

### Usage

```bash
./accounts/create-cruncher.sh <number> <crunch_name>
```

### Parameters

- `<number>`: A unique number for the cruncher (e.g., 1, 2, 3...)
- `<crunch_name>`: The name of the crunch to register with

### Examples

```bash
# Create cruncher_1 and register to "test-competition"
./accounts/create-cruncher.sh 1 test-competition

# Create cruncher_2 and register to "winter-challenge" 
./accounts/create-cruncher.sh 2 winter-challenge
```

### What the script does

1. **Creates keypair**: Generates `./accounts/crunchers/cruncher_<number>.json`
2. **Funds account**: Airdrops 0.02 SOL to the new address
3. **Creates cruncher**: Calls `ts-node ./cli/packages/cruncher-cli/src/index.ts create user_<number>`
4. **Registers to crunch**: Calls `ts-node ./cli/packages/cruncher-cli/src/index.ts register <crunch_name> user_<number>`
5. **Adds model**: Calls `ts-node ./cli/packages/cruncher-cli/src/index.ts model add <crunch_name> model_user_<number> "submission1" "resource1" "GPU" "START"`

### Prerequisites

- Local Solana validator running (`solana-test-validator`)
- TypeScript and dependencies installed (`yarn install`)
- `solana` CLI tools available in PATH

### Output Files

- **Keypair**: `./accounts/crunchers/cruncher_<number>.json`
- **Cruncher name**: `user_<number>`
- **Model ID**: `model_user_<number>`

### Next Steps

After running the script, you can:

- Update model: `ts-node ./cli/packages/cruncher-cli/src/index.ts model update <crunch_name> model_user_<number> '{"score": 0.95}' --wallet ./accounts/crunchers/cruncher_1.json`
- Check status: `ts-node ./cli/packages/cruncher-cli/src/index.ts get --wallet ./accounts/crunchers/cruncher_1.json`
- Claim rewards: `ts-node ./cli/packages/cruncher-cli/src/index.ts claim <crunch_name> --wallet ./accounts/crunchers/cruncher_1.json`