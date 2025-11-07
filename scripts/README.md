# CrunchDAO Protocol Scripts

This directory contains utility scripts for managing and verifying CrunchDAO protocol data.

## Available Scripts

### 1. verify-crunch.js

Verifies the integrity of cruncher lists by comparing the order in `crunch.crunchers` array with the `cruncherIndex` stored in each CheckpointClaimRecord.

**Usage:**
```bash
node scripts/verify-crunch.js <crunch-name> <output-file> [network]
```

**Parameters:**
- `crunch-name`: Name of the crunch to verify (e.g., "bird-game", "bird-game-1.0")
- `output-file`: Path to save the verification report
- `network`: Network to use - "mainnet", "devnet", or "localhost" (default: "mainnet")

**Examples:**
```bash
# Verify bird-game-1.0 on mainnet
node scripts/verify-crunch.js bird-game-1.0 scripts/bird-game-1.0.crosscheck.mainnet.log mainnet

# Verify bird-game on devnet
node scripts/verify-crunch.js bird-game scripts/bird-game.crosscheck.devnet.log devnet
```

**Output Format:**
The script generates a report with:
- List Index: Position in the `crunch.crunchers` array
- Cruncher Address: Public key of the cruncher
- ClaimRecord Address: Address of the CheckpointClaimRecord PDA
- ClaimRecord Index: The `cruncherIndex` stored in the CheckpointClaimRecord
- Status: ✓ if indices match, ✗ MISMATCH if they don't

**Notes:**
- Uses Helius RPC for mainnet to avoid rate limiting
- Adds delays between requests to prevent hitting rate limits
- Reports any mismatches at the end with full details

---

### 2. export-crunchers.js

Exports the list of cruncher addresses from a crunch account.

**Usage:**
```bash
node scripts/export-crunchers.js <crunch-address> <output-file> [network]
```

**Parameters:**
- `crunch-address`: Public key of the crunch account
- `output-file`: Path to save the cruncher addresses
- `network`: Network to use - "mainnet", "devnet", or "localhost" (default: "devnet")

**Example:**
```bash
node scripts/export-crunchers.js 2TdxbJXtj3mwnHVdf1KcdEgsXHhUfg2rJSDTNb5WXcsS scripts/crunchers.devnet.log devnet
```

**Output:**
Saves one cruncher address per line to the output file.

---

### 3. crosscheck-crunchers.js

Processes a list of cruncher addresses and fetches their CheckpointClaimRecord data to verify indices.

**Usage:**
```bash
node scripts/crosscheck-crunchers.js <crunch-address> <input-file> <output-file> [network]
```

**Parameters:**
- `crunch-address`: Public key of the crunch account
- `input-file`: File containing cruncher addresses (one per line)
- `output-file`: Path to save the crosscheck report
- `network`: Network to use (default: "devnet")

**Example:**
```bash
node scripts/crosscheck-crunchers.js 2TdxbJXtj3mwnHVdf1KcdEgsXHhUfg2rJSDTNb5WXcsS scripts/crunchers.devnet.log scripts/crunchers.crosscheck.devnet.log devnet
```

---

### 4. get-checkpoint-claim-record.js

Calculates the CheckpointClaimRecord PDA address for a specific wallet and crunch.

**Usage:**
```bash
node scripts/get-checkpoint-claim-record.js <wallet-address> <crunch-address>
```

**Parameters:**
- `wallet-address`: Public key of the cruncher's wallet
- `crunch-address`: Public key of the crunch account

**Example:**
```bash
node scripts/get-checkpoint-claim-record.js FAtWLracsngzHM8nKKJSJ2ucPmqqDUGPkzVvKdHqzZ2g 2TdxbJXtj3mwnHVdf1KcdEgsXHhUfg2rJSDTNb5WXcsS
```

**Output:**
Displays:
- Cruncher PDA address and bump
- CheckpointClaimRecord PDA address and bump

---

## Common Use Cases

### Verify a crunch on mainnet
```bash
node scripts/verify-crunch.js bird-game-1.0 results.log mainnet
```

### Export and crosscheck crunchers
```bash
# First export the cruncher list
node scripts/export-crunchers.js 2TdxbJXtj3mwnHVdf1KcdEgsXHhUfg2rJSDTNb5WXcsS crunchers.log devnet

# Then crosscheck with claim records
node scripts/crosscheck-crunchers.js 2TdxbJXtj3mwnHVdf1KcdEgsXHhUfg2rJSDTNb5WXcsS crunchers.log crosscheck.log devnet
```

### Find a specific cruncher's claim record
```bash
node scripts/get-checkpoint-claim-record.js <wallet-address> <crunch-address>
```

---

## Requirements

All scripts require:
- Node.js v16 or higher
- `@solana/web3.js`
- `@coral-xyz/anchor`
- Compiled coordinator IDL at `../target/idl/coordinator.json`

---

## Network Configuration

### RPC Endpoints:
- **Mainnet**: Uses Helius RPC (configured in verify-crunch.js)
- **Devnet**: `https://api.devnet.solana.com`
- **Localhost**: `http://127.0.0.1:8899`

### Program ID:
- Coordinator Program: `CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN`

---

## Known Issues

### Index Mismatches
Some crunches may have mismatches between the list index and claim record index. This can occur when:
1. The crunchers array was manually modified
2. Crunchers were removed or reordered
3. The registration state was reset

The verification scripts help identify these discrepancies for investigation.

---

## Generated Files

Scripts generate log files with the following naming conventions:
- `crunchers.<network>.log` - Raw cruncher address lists
- `crunchers.crosscheck.<network>.log` - Crosscheck verification reports
- `<crunch-name>.crosscheck.<network>.log` - Full crunch verification reports
