# getProgramAccounts - Fetch Coordinator Program Accounts

This script fetches all accounts owned by the Coordinator program using Helius's `getProgramAccounts` RPC method.

## Purpose

Efficiently backfill and sync account state for all accounts owned by:
- **Coordinator Program**: `CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN`

## Setup

1. **Configure environment variables**:
   ```bash
   cd /Users/boris/projects/crunch/crunchdao-protocol/account_indexing/helius
   cp .env.example .env
   ```

2. **Add your Helius API key** to `.env`:
   ```bash
   HELIUS_API_KEY=your-actual-api-key-here
   ```

## Usage

### Basic Version (No Pagination)
```bash
cd /Users/boris/projects/crunch/crunchdao-protocol/account_indexing/helius
npm run get-accounts
```
**Use for**: Quick tests, small programs (< 1,000 accounts)

### Paginated Version (Recommended) ✅
```bash
npm run get-accounts-paginated
```
**Use for**: Production, large programs, reliable fetching

**Note**: The paginated version uses `getProgramAccountsV2` which supports cursor-based pagination. See [PAGINATION.md](PAGINATION.md) for details.

### Save and Analyze
```bash
# Save accounts with analysis (fast)
npm run save-accounts

# Save accounts WITH decoding (slower, but provides structured data)
npm run save-accounts-decoded
```
**Decoding**: Uses Coordinator IDL to decode account data into structured format. Adds ~50% overhead but provides typed data. See [DECODING.md](DECODING.md) for performance details.

### Output Example:

```
================================================================================
Helius getProgramAccounts - Coordinator Program
================================================================================

Making request to Helius...
Endpoint: https://mainnet.helius-rpc.com
Program: CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN
Encoding: base64

✅ Successfully fetched accounts
Duration: 1234ms

================================================================================
Summary
================================================================================
Total accounts: 42

Accounts by size:
--------------------------------------------------------------------------------
    234 bytes:   15 accounts
    456 bytes:   20 accounts
    789 bytes:    7 accounts

Sample accounts:
--------------------------------------------------------------------------------

Account 1:
  Address: 6G5zQeHaDFdXMxP4z5rxH3BQJN2WNpMUEWVNAjeZTeNC
  Owner: CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN
  Lamports: 2039280
  Size: 234 bytes
  Executable: false
  Rent Epoch: 0
  Data (first 64 chars): SGVsbG8gV29ybGQ=...

================================================================================
✅ Done!
================================================================================
```

## API Features

### Basic Usage
```typescript
import { getProgramAccounts } from './fetchAccounts';

const accounts = await getProgramAccounts(
  "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"
);
```

### Incremental Sync
```typescript
// Fetch only accounts changed since a specific slot
const accounts = await getProgramAccounts(
  "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN",
  {
    encoding: 'base64',
    changedSinceSlot: 123456789
  }
);
```

This is useful for:
- **Initial backfill**: Fetch all accounts without `changedSinceSlot`
- **Incremental updates**: Periodically fetch with `changedSinceSlot` set to last processed slot

## Encoding Options

- **`base64`** (default): Compact binary encoding, good for decoding with Anchor
- **`base58`**: Human-readable but larger
- **`jsonParsed`**: Helius attempts to parse known account types

## Account Categories

Based on the Coordinator program structure, accounts are likely:

| Size | Type | Description |
|------|------|-------------|
| ~200 bytes | Coordinator | Main coordinator state |
| ~300 bytes | Crunch | Competition/crunch data |
| ~150 bytes | Model | Model submission data |
| ~100 bytes | Cruncher | Participant data |
| Varies | Checkpoint | Checkpoint and prize data |

Use the account size categorization in the output to identify account types before decoding.

## Next Steps

1. **Decode accounts**: Use Anchor to decode account data based on IDL
2. **Store in database**: Insert/update accounts in your PostgreSQL database
3. **Incremental sync**: Set up periodic polling with `changedSinceSlot`

## API Documentation

Helius getProgramAccounts docs: https://www.helius.dev/docs/api-reference/rpc/http/getprogramaccounts

## Advantages over gRPC for Backfilling

| Feature | getProgramAccounts (HTTP) | gRPC StreamTransactions |
|---------|--------------------------|-------------------------|
| **Use case** | Fetch current account state | Fetch historical transactions |
| **Speed** | ✅ Very fast (single request) | ❌ Slow (must replay history) |
| **Complexity** | ✅ Simple HTTP POST | ❌ Complex gRPC streaming |
| **Data** | ✅ Current state only | All historical transactions |
| **Best for** | Initial backfill, state sync | Event replay, audit trail |

**Recommendation**: Use `getProgramAccounts` for backfilling account state, use gRPC only if you need transaction history or real-time streaming.
