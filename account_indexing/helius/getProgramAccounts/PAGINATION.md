# Pagination in getProgramAccounts

## Short Answer

**Yes, Helius supports pagination!** Use `getProgramAccountsV2` for cursor-based pagination.

## Two Versions Available

### V1: `getProgramAccounts` (Original)
- ❌ **No pagination**
- Returns all accounts in a single response
- **Problem**: Can timeout or fail with large account sets
- **Use case**: Small programs with < 1,000 accounts

### V2: `getProgramAccountsV2` (Recommended) ✅
- ✅ **Cursor-based pagination**
- Fetch 1-10,000 accounts per request
- **Handles large programs** (100,000+ accounts)
- **Use case**: Production systems, large programs

## How Pagination Works

### Request Pattern

```typescript
// First request - no paginationKey
{
  "method": "getProgramAccountsV2",
  "params": [
    "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN",
    {
      "encoding": "base64",
      "limit": 10000
    }
  ]
}

// Response includes paginationKey
{
  "result": {
    "accounts": [...],
    "paginationKey": "eyJzbG90IjoxMjM0NTY3ODl9",  // Cursor for next page
    "totalResults": 25000
  }
}

// Second request - use paginationKey from previous response
{
  "method": "getProgramAccountsV2",
  "params": [
    "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN",
    {
      "encoding": "base64",
      "limit": 10000,
      "paginationKey": "eyJzbG90IjoxMjM0NTY3ODl9"  // From previous response
    }
  ]
}
```

### Iteration Pattern

```typescript
let allAccounts = [];
let paginationKey = null;

do {
  const response = await getProgramAccountsV2(programId, {
    limit: 10000,
    paginationKey
  });

  allAccounts.push(...response.accounts);
  paginationKey = response.paginationKey; // null when done

} while (paginationKey !== null);
```

**Important**: End of pagination is indicated when `paginationKey` is `null`, not when fewer accounts are returned!

## Usage

### Basic (V1 - No Pagination)
```bash
npm run get-accounts
```
Good for: Quick checks, small programs

### Paginated (V2 - With Pagination) ✅
```bash
npm run get-accounts-paginated
```
Good for: Production, large programs, reliable fetching

## Example Output

```
================================================================================
Helius getProgramAccountsV2 (Paginated) - Coordinator Program
================================================================================

Fetching accounts with pagination...
Program: CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN
Encoding: base64

Fetching page 1...
  Got 10000 accounts (Total so far: 10000/25000)
  Progress: 40.0%

Fetching page 2...
  Got 10000 accounts (Total so far: 20000/25000)
  Progress: 80.0%

Fetching page 3...
  Got 5000 accounts (Total so far: 25000/25000)
  Progress: 100.0%

✅ Fetched all 25000 accounts in 3 page(s)

Duration: 4532ms (4.53s)
```

## Performance Comparison

| Metric | V1 (No Pagination) | V2 (Paginated) |
|--------|-------------------|----------------|
| **Max accounts per request** | Unlimited (can fail) | 10,000 |
| **Reliability** | ❌ Fails on large sets | ✅ Always works |
| **Progress tracking** | ❌ No | ✅ Yes |
| **Memory efficiency** | ❌ All at once | ✅ Can process per page |
| **Timeout risk** | ❌ High | ✅ Low |

## When Each Version Times Out

### V1 Timeout Risk
```
< 1,000 accounts   ✅ Works fine
1,000-5,000 accounts   ⚠️ May timeout
> 5,000 accounts   ❌ Likely to fail
```

### V2 Pagination Guarantee
```
Any number of accounts ✅ Works reliably
(fetches 10,000 at a time)
```

## Production Recommendation

**Always use V2 (paginated) in production:**

```typescript
import { getAllProgramAccounts } from './fetchAccountsPaginated';

// Automatically handles pagination
const accounts = await getAllProgramAccounts(programId, {
  encoding: 'base64',
  onProgress: (fetched, total) => {
    console.log(`Fetched ${fetched}/${total} accounts`);
  }
});
```

## Incremental Syncing with Pagination

Combine `changedSinceSlot` with pagination for efficient updates:

```typescript
const lastSlot = await db.getLastProcessedSlot();

const changedAccounts = await getAllProgramAccounts(programId, {
  encoding: 'base64',
  changedSinceSlot: lastSlot  // Only fetch accounts changed since last sync
});

// Update database with changed accounts
for (const account of changedAccounts) {
  await db.upsert(account);
}
```

## API Limits

| Parameter | Limit |
|-----------|-------|
| **limit** | 1 - 10,000 per request |
| **Total accounts** | No limit (paginate as needed) |
| **Request rate** | Subject to Helius plan limits |

## Summary

- ✅ **Use `fetchAccountsPaginated.ts`** for production
- ✅ Handles any number of accounts reliably
- ✅ Shows progress during fetching
- ✅ Supports incremental syncing with `changedSinceSlot`
- ✅ No timeout risk

The paginated version (`getProgramAccountsV2`) is the **recommended approach** for all production use cases.
