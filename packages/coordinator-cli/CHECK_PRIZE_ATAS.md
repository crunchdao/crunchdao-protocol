# Check Prize ATAs Command

This command reads a prize file (used for checkpoint creation) and checks if all cruncher wallets associated with the models in that file have USDC Associated Token Accounts (ATAs). It can optionally create missing ATAs.

## Why This Is Needed

Before creating a checkpoint with prizes, crunchers need USDC ATAs to receive their rewards. If a cruncher tries to claim without an ATA, the transaction will fail. This command helps ensure all prize recipients are ready to claim.

## Usage

### Check ATAs (Read-Only)

Check if all prize recipients have USDC ATAs without creating them:

```bash
crunch-coordinator crunch check-prize-atas <crunchName> <prizeFileName>
```

**Example:**
```bash
crunch-coordinator crunch check-prize-atas my-crunch prizes.jsonl
```

### Create Missing ATAs

Create USDC ATAs for all prize recipients that don't have them:

```bash
crunch-coordinator crunch check-prize-atas <crunchName> <prizeFileName> --create
```

**Example:**
```bash
crunch-coordinator crunch check-prize-atas my-crunch prizes.jsonl --create
```

## Prize File Format

The command expects a JSONL (JSON Lines) file where each line is a JSON object:

```jsonl
{"timestamp": 1234567890, "model": "model_id_1", "prize": 1000000}
{"timestamp": 1234567890, "model": "model_id_2", "prize": 500000}
{"timestamp": 1234567890, "model": "model_id_3", "prize": 250000}
```

**Fields:**
- `timestamp` (number): Unix timestamp
- `model` (string): Model ID registered in the crunch
- `prize` (number): Prize amount in micro-USDC (1 USDC = 1,000,000 micro-USDC)
- `prizeId` (string, optional): Optional identifier for the prize

## Output

The command displays:

1. **File Information**: Crunch name, prize file, network, USDC mint
2. **Prize Processing**: Number of prizes and unique crunchers
3. **Per-Cruncher Status**: Index, name, wallet, prize amount, ATA status
4. **Summary**: Total crunchers, total prize amount, how many have ATAs

### Example Output

```
✓ Checking USDC ATAs for prize file: prizes.jsonl

Prize File USDC ATA Check
Network: devnet
Crunch: my-crunch (7abc...xyz)
Prize File: prizes.jsonl
USDC Mint: 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU

Processing 10 prize(s)...
Found 5 unique cruncher(s) to receive prizes

Account Status
┌───────┬──────────────┬─────────────┬───────────────┬──────────┬──────────────┐
│ Index │ Name         │ Wallet      │ Prize (USDC)  │ Status   │ USDC ATA     │
├───────┼──────────────┼─────────────┼───────────────┼──────────┼──────────────┤
│ 0     │ alice        │ 2VfSphzs... │ 100.00        │ ✓ Exists │ FpQx2Y8d...  │
│ 1     │ bob          │ 9xKmN4pT... │ 50.00         │ ✗ Missing│ -            │
│ 2     │ charlie      │ 4hBt9sFm... │ 25.00         │ ✓ Exists │ 3dRf5gHj...  │
└───────┴──────────────┴─────────────┴───────────────┴──────────┴──────────────┘

Summary
Total Crunchers:      5
Total Prize Amount:   500.00 USDC
With USDC ATA:        4
Missing USDC ATA:     1

⚠️  Missing Accounts Found
1 cruncher wallet(s) don't have USDC Associated Token Accounts
Run with --create flag to create them automatically
```

### With --create Flag

```
✓ Created USDC ATA for bob (9xKmN4pT...)

✅ All cruncher USDC Associated Token Accounts ready
```

## How It Works

1. **Reads Prize File**: Parses the JSONL file with model IDs and prizes
2. **Prepares Prizes**: Uses `checkpointPreparePrizes` to map models to crunchers
   - Looks up each model to find its owner (cruncher)
   - Groups prizes by cruncher (if multiple prizes for same cruncher)
   - Resolves cruncher names for display
3. **Checks ATAs**: For each unique cruncher, checks if USDC ATA exists
4. **Creates ATAs** (with `--create`): Creates missing ATAs, paid by your wallet

## Workflow

**Recommended workflow before checkpoint creation:**

```bash
# 1. Check which crunchers need ATAs
crunch-coordinator crunch check-prize-atas my-crunch prizes.jsonl

# 2. Create missing ATAs
crunch-coordinator crunch check-prize-atas my-crunch prizes.jsonl --create

# 3. Create checkpoint (all crunchers now ready to claim)
crunch-coordinator crunch checkpoint-create my-crunch prizes.jsonl
```

## Notes

- **Network Detection**: USDC mint is automatically detected based on your network (devnet/mainnet)
- **Payer**: The wallet in your config pays for ATA creation (~0.002 SOL per ATA)
- **Idempotent**: Running with `--create` multiple times is safe - only creates missing ATAs
- **Model Validation**: Fails if any model in the prize file doesn't exist in the crunch
- **Aggregation**: If multiple prizes go to the same cruncher, they're summed in the display

## Comparison with Other Commands

### vs `crunch check-atas`
- **`check-atas`**: Checks ALL crunchers registered in a crunch
- **`check-prize-atas`**: Checks ONLY crunchers that will receive prizes in a specific checkpoint

Use `check-prize-atas` when:
- You have a prize file ready and want to ensure recipients are ready
- You only want to create ATAs for actual prize winners (not all participants)

Use `check-atas` when:
- You want to ensure all participants can claim (even if they don't win this round)
- You don't have a prize file yet

## Error Messages

### "Failed to read prize file"
The prize file doesn't exist or has invalid JSON format.
- Check the file path
- Ensure each line is valid JSON

### "Failed to prepare prizes"
One or more models in the prize file don't exist or aren't registered in the crunch.
- Verify all model IDs are correct
- Check that models are registered in the specified crunch

### "Model address not found for modelId"
A model ID in the prize file doesn't exist on-chain.
- Verify the model ID is correct
- Ensure the model has been registered

## Troubleshooting

### "No prepared prizes found"
- The prize file is empty or has no valid entries
- All models might belong to crunchers not in this crunch

### Error creating ATA
Check that:
- Your wallet has sufficient SOL for rent (~0.002 SOL per ATA)
- You have the correct network selected
- The cruncher wallet address is valid
