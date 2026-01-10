# Account State Backfilling Strategy

## Your Goal: Backfill Database with Coordinator Program Accounts

Based on your indexer design, you want to:
1. **Fetch all account state** owned by the Coordinator program
2. **Decode and store** in PostgreSQL database
3. **Keep synced** with blockchain updates

## The Right Tool for the Job

### ❌ **Don't Use**: gRPC StreamTransactions for Backfilling

**Why transactions are wrong for account state:**
- Transactions show **what happened**, not **current state**
- Need to replay entire history to reconstruct current state
- Slow and complex
- Must process every transaction since account creation

**Example**: To get current balance of 100 accounts:
- ❌ With transactions: Download 10,000+ transactions, replay all balance changes
- ✅ With getProgramAccounts: One API call, get current balances

### ✅ **Use**: Helius getProgramAccounts (HTTP RPC)

**Why this is correct:**
- Returns **current state** of all accounts owned by a program
- Single API call
- Fast and simple
- No need to process historical data

## How Account State Works on Solana

Every account on Solana has:
```typescript
{
  address: PublicKey,
  owner: PublicKey,        // The program that owns this account
  lamports: number,        // SOL balance
  data: Buffer,            // Account state (encoded with Anchor/Borsh)
  executable: boolean,
  rentEpoch: number
}
```

For your Coordinator program (`CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN`), you have accounts like:
- `Coordinator` account (global state)
- `Crunch` accounts (one per competition)
- `Model` accounts (one per submission)
- `Cruncher` accounts (one per participant)
- `Checkpoint` accounts (one per checkpoint)

## Complete Backfill Strategy

### Phase 1: Initial Backfill (Use getProgramAccounts)

```typescript
// 1. Fetch all current account state
const accounts = await getProgramAccounts("CRGhjZGv6...");

// 2. Decode each account based on discriminator
for (const account of accounts) {
  const accountType = identifyAccountType(account.data);
  const decoded = decodeAccount(accountType, account.data);

  // 3. Upsert to database
  await db.upsert({
    address: account.pubkey,
    accountType,
    data: decoded,
    lamports: account.lamports,
    slot: currentSlot,
    updatedAt: new Date()
  });
}
```

**This gives you current state of ALL accounts in one go.**

### Phase 2: Real-time Sync (Use Helius Webhooks or Yellowstone Geyser)

Once you have current state, keep it synced:

**Option A: Helius Webhooks** (Simplest)
```typescript
// Subscribe to account changes
helius.webhook.subscribe({
  accountAddresses: ["CRGhjZGv6..."], // Program ID
  transactionTypes: ["any"],
  webhookURL: "https://your-server.com/webhook"
});

// Your webhook receives updates when accounts change
app.post('/webhook', (req, res) => {
  const { account } = req.body;
  // Update database with new account state
  await db.update(account);
});
```

**Option B: Yellowstone Geyser** (Your triton.ts)
```typescript
client.subscribe({
  accounts: {
    coordinator: {
      owner: [COORDINATOR_PROGRAM_ID],
      filters: []
    }
  }
});

stream.on('data', (data) => {
  // Receive real-time account updates
  // Update database
});
```

### Phase 3: Incremental Sync (Use changedSinceSlot)

For periodic re-syncs:
```typescript
// Get last processed slot from database
const lastSlot = await db.getLastProcessedSlot();

// Fetch only accounts changed since last sync
const changedAccounts = await getProgramAccounts("CRGhjZGv6...", {
  changedSinceSlot: lastSlot
});

// Update only changed accounts
for (const account of changedAccounts) {
  await db.upsert(account);
}
```

## When to Use Each Tool

| Tool | Use Case | Speed | Complexity |
|------|----------|-------|------------|
| **getProgramAccounts** | Initial backfill | ⚡ Very fast | ✅ Simple |
| **getProgramAccounts + changedSinceSlot** | Periodic re-sync | ⚡ Fast | ✅ Simple |
| **Helius Webhooks** | Real-time updates | ⚡ Instant | ✅ Simple |
| **Yellowstone Geyser** | Real-time streaming | ⚡ Instant | ⚠️ Moderate |
| **Old Faithful gRPC** | Historical transactions | 🐌 Slow | ⚠️ Complex |
| **StreamTransactions** | Audit trail, events | 🐌 Very slow | ❌ Complex |

## Recommended Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    INITIAL BACKFILL                         │
│                                                             │
│  1. getProgramAccounts (HTTP)                               │
│     ↓                                                       │
│  2. Decode all accounts                                     │
│     ↓                                                       │
│  3. Insert into PostgreSQL                                  │
│                                                             │
│  Status: ✅ Database now has current state                  │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                   REAL-TIME SYNC                            │
│                                                             │
│  Helius Webhook OR Yellowstone Geyser                       │
│     ↓                                                       │
│  Receive account update                                     │
│     ↓                                                       │
│  Update PostgreSQL (UPSERT)                                 │
│                                                             │
│  Status: ✅ Database stays in sync                          │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│              PERIODIC RE-SYNC (Optional)                    │
│                                                             │
│  Every 10 minutes:                                          │
│  1. getProgramAccounts(changedSinceSlot: lastSlot)          │
│     ↓                                                       │
│  2. Update only changed accounts                            │
│                                                             │
│  Status: ✅ Ensures no missed updates                       │
└─────────────────────────────────────────────────────────────┘
```

## Why NOT Use Transactions for Account State?

### Transactions tell you EVENTS, not STATE

```typescript
// ❌ Wrong approach: Reconstruct state from transactions
const transactions = await streamTransactions({ /* slot range */ });

// Now you need to:
// 1. Replay every transaction
// 2. Decode every instruction
// 3. Manually update account state
// 4. Handle account initialization, updates, closes
// 5. Track all account changes across thousands of transactions

// Result: Slow, complex, error-prone
```

```typescript
// ✅ Correct approach: Fetch current state directly
const accounts = await getProgramAccounts(programId);

// You get:
// - Current state of ALL accounts
// - One API call
// - Already decoded (just need to deserialize)

// Result: Fast, simple, reliable
```

## Where Account State Comes From

Your `fetchAccounts.ts` fetches from:
```
Helius RPC → Solana Validator → Current Account State
```

Helius maintains a full Solana node and serves current account data via RPC.

**No gRPC needed for account state!** gRPC (Old Faithful/Yellowstone) is for:
- Historical transaction data
- Real-time transaction streaming
- Event replay

## Summary

### For Your Use Case (Account State Backfilling):

✅ **Use**: `getProgramAccounts` (the script I created)
- Simple HTTP POST request
- Returns all current account state
- Fast and efficient
- Perfect for backfilling

❌ **Don't Use**: gRPC StreamTransactions
- Designed for transaction history
- Complex to implement
- Slow for backfilling
- Wrong tool for the job

### Next Steps:

1. **Run the script** to see what accounts exist
2. **Decode the accounts** using your Coordinator IDL
3. **Store in database** with proper schema
4. **Set up real-time sync** with Helius webhooks or Yellowstone
5. **Optionally** use `changedSinceSlot` for periodic re-syncs
