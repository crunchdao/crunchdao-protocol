# Triton/Yellowstone gRPC Transaction Fetching

This directory contains scripts for fetching Solana transactions using different methods.

## Transaction Target
- **Signature**: `4z246pQnhwEUCr4yeeD25mpCQL9dFF9yEkMGwiedSw2NthKWQDFJzhszKdCsQwcnxgbMygAyJiW63kw2RcsNyVEW`
- **Slot**: 391,516,702
- **Instruction**: `add_or_update_model` on Coordinator program
- **Accounts Modified**: 5 writable accounts (1 with balance change)

## Scripts

### 1. Real-time Monitoring (✅ Works)
```bash
yarn start  # or: npx tsx triton.ts
```
Uses Yellowstone gRPC for real-time transaction streaming on the coordinator program.

**Endpoint**: `ENDPOINT` + `TOKEN` from `.env`

### 2. Historical Fetch via Solana RPC (✅ Works)
```bash
yarn fetch-historical  # or: npx tsx fetch-historical-tx.ts
```
Fetches historical transaction using standard Solana RPC (`@solana/web3.js`).

**Output includes**:
- All 9 account keys involved
- Balance changes
- Decoded instruction data
- Transaction metadata
- Log messages
- List of writable accounts

**Pros**: Simple, reliable, works for any historical transaction
**Cons**: One transaction at a time, not streaming

### 3. Old Faithful with Slot Range (⚠️ Rate Limited)
```bash
yarn fetch-slots  # or: npx tsx fetch-with-slots.ts
```
Attempts to use Yellowstone gRPC client with Old Faithful endpoint and slot range parameters.

**Endpoint**: `ENDPOINT_OLDFAITHFUL` + `TOKEN_OLDFAITHFUL` from `.env`

**Status**: Currently getting 429 Too Many Requests errors. This could indicate:
- Rate limiting on the Old Faithful endpoint
- Endpoint might require different gRPC configuration
- The URL format might be for HTTP/REST rather than pure gRPC

## Findings

### Yellowstone gRPC vs Old Faithful

**Your current endpoint** (`crunchda-solanam-d159.mainnet.rpcpool.com`) runs:
- **Yellowstone gRPC Geyser** (version 10.0.1)
- Designed for **real-time streaming** only
- Does NOT support historical slot range queries out of the box

**Old Faithful** would provide:
- Historical transaction queries with `start_slot` and `end_slot`
- According to docs: https://docs.old-faithful.net/references/grpc-methods/examples

### Request Format Attempted

Based on Old Faithful documentation, we tried adding to the subscription request:

```typescript
const request = {
  start_slot: 391516697,  // TARGET_SLOT - 5
  end_slot: 391516707,    // TARGET_SLOT + 5
  slots: { ... },
  accounts: { ... },
  transactions: {
    coordinator_transactions: {
      accountInclude: ["CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"],
      vote: false,
    },
  },
  // ... other filters
};
```

## Recommendations

### For Production Indexing

1. **Real-time Streaming** (Current capability ✅)
   - Use `triton.ts` for ongoing transaction monitoring
   - Processes transactions as they happen
   - Best for: Keeping database up-to-date with live data

2. **Historical Backfill** (Use RPC ✅)
   - Use `fetch-historical-tx.ts` as template
   - Fetch transactions by signature via Solana RPC
   - Works reliably for any past transaction
   - Best for: Initial database population, filling gaps

3. **Slot-Range Historical Queries** (Investigate ⚠️)
   - Check with RPCPool support about Old Faithful API availability
   - Verify correct endpoint format for historical gRPC queries
   - May need dedicated Old Faithful endpoint (not Yellowstone Geyser)
   - Best for: Efficient historical data retrieval when available

## Next Steps

To get slot-range queries working:

1. **Verify endpoint** - Confirm the Old Faithful endpoint format with RPCPool
   - Is it a dedicated gRPC port?
   - Does it need a different URL format?

2. **Check rate limits** - The 429 errors suggest limits on your plan
   - Contact RPCPool support
   - May need to upgrade or adjust request rate

3. **Alternative: Hybrid approach** - Combine methods:
   - Use RPC to get signatures for a slot range
   - Fetch each transaction individually
   - Less efficient but works with current setup

## Example Output (from successful RPC fetch)

```
Transaction: add_or_update_model
- Crunch: "bird-game-1.0"
- Model ID: "12215"
- Submission ID: "37892"
- Hardware: CPU
- Desired State: START

5 writable accounts identified
Balance change: -10,000 lamports (fee)
Compute units: 64,406
Status: SUCCESS ✓
```

## Files

- `triton.ts` - Real-time Yellowstone gRPC monitoring
- `fetch-historical-tx.ts` - Historical fetch via Solana RPC (✅ recommended)
- `fetch-with-slots.ts` - Attempted Old Faithful slot-range query
- `decoder.ts` - Anchor instruction decoder
- `test-oldfaithful.ts` - Old Faithful endpoint test
- `package.json` - Scripts and dependencies
- `.env` - Endpoint configuration (not in git)
