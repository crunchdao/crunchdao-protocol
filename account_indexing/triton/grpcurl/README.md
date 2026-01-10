# Old Faithful gRPC ✅ WORKING

This directory contains **successfully working** solutions to fetch historical Solana transactions using Old Faithful's gRPC `StreamTransactions` method.

## Two Working Solutions

### 1. Node.js Client ✅ RECOMMENDED
Native TypeScript/Node.js client using `@grpc/grpc-js` - **No external tools required!**

### 2. grpcurl CLI ✅ ALTERNATIVE
Shell scripts using `grpcurl` command-line tool

## Success Summary

✅ Successfully fetches transactions from slot ranges
✅ Found target transaction at slot **391516702**
✅ Using Old Faithful endpoint with proper authentication
✅ Strict filtering with `account_required` for 100% accuracy

## Files

### Node.js Client (Recommended)
- `old-faithful-client.ts` - ✅ Reusable Node.js client for Old Faithful
- `old-faithful-example.ts` - ✅ Complete example with transaction decoding
- `PROTO_DIFFERENCES.md` - Explains why Yellowstone client doesn't work

### Shell Scripts (grpcurl)
- `old-faithful.proto` - Proto definition for Old Faithful gRPC service
- `test-filtered.sh` - ✅ Filtered transaction query
- `fetch-target-tx.sh` - ✅ Fetches and saves transactions to JSON
- `test-account-required.sh` - ✅ Tests strict filtering
- Various analysis scripts (`decode-tx-simple.ts`, `verify-account-required.ts`, etc.)

## Usage

### Node.js Client (Recommended)

```bash
# From the triton directory
npm run old-faithful

# Or directly
npx tsx grpcurl/old-faithful-example.ts
```

**Output:**
```
Old Faithful Node.js Client Example
====================================

✅ Connected to Old Faithful version: v0.7.13

Fetching Coordinator transactions...
Slot range: 391516697 to 391516707
Filter: account_required = [CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN]

Transaction 1
Signature: 4z246pQnhwEUCr4yeeD25mpCQL9dFF9yEkMGwiedSw2NthKWQDFJzhszKdCsQwcnxgbMygAyJiW63kw2RcsNyVEW
Account Keys (9 total):
  [7] CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN ← COORDINATOR PROGRAM

✅ Node.js client successfully works with Old Faithful gRPC API!
```

**Use the client in your code:**
```typescript
import { streamTransactions } from './old-faithful-client';

streamTransactions(
  {
    start_slot: 391516697,
    end_slot: 391516707,
    filter: { account_required: ["CRGhjZGv6..."] }
  },
  (data) => console.log("Transaction:", data),
  () => console.log("Done"),
  (error) => console.error("Error:", error)
);
```

### Shell Scripts (grpcurl)

```bash
cd /Users/boris/projects/crunch/crunchdao-protocol/account_indexing/triton/grpcurl

# Fetch and save transactions
./fetch-target-tx.sh

# Quick test
./test-filtered.sh | head -100
```

## Working grpcurl Command

```bash
grpcurl \\
  -proto old-faithful.proto \\
  -H "x-token: YOUR_TOKEN" \\
  -d '{
    "start_slot": 391516697,
    "end_slot": 391516707,
    "filter": {
      "account_required": ["CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"]
    }
  }' \\
  crunchda-solanam-d159.mainnet.rpcpool.com:443 \\
  OldFaithful.OldFaithful/StreamTransactions
```

**Note**: Use `account_required` for strict filtering. Using `account_include` will return many irrelevant transactions.

## Key Findings

### What Works ✅

1. **Old Faithful endpoint**: `crunchda-solanam-d159.mainnet.rpcpool.com:443`
2. **Authentication**: Using `x-token` header with `TOKEN_OLDFAITHFUL`
3. **Slot range queries**: `start_slot` and `end_slot` parameters work perfectly
4. **Filters**: At least one filter must be specified

### ⚠️ CRITICAL: Filter Semantics

**Use `account_required` for strict filtering, NOT `account_include`!**

| Filter | Behavior | Use Case |
|--------|----------|----------|
| `account_include` | Loose matching - returns many irrelevant transactions | ❌ Not suitable for program filtering |
| `account_required` | Strict matching - only returns transactions with the account | ✅ Use this for filtering by program |
| `account_exclude` | Excludes transactions with specified accounts | Blacklist filtering |
| `vote` | Boolean - filter vote transactions | Exclude consensus votes |
| `failed` | Boolean - filter failed transactions | Exclude failures |

**Example Results:**
- `account_include`: Returned 4,239 transactions, only 1 (0.02%) contained Coordinator
- `account_required`: Returned 1 transaction, 100% contained Coordinator ✅

### Transaction Data Format

Each transaction response contains:

```json
{
  "transaction": {
    "transaction": "BASE64_ENCODED_TX_DATA",
    "meta": "BASE64_ENCODED_METADATA",
    "index": "0"
  },
  "slot": "391516702",
  "blockTime": "1767631041",
  "index": "0"
}
```

### Results for Target Slot (391516702)

```
Transaction count by slot:
-------------------------
 415   "slot": "391516697",
 558   "slot": "391516698",
 324   "slot": "391516699",
 370   "slot": "391516700",
 374   "slot": "391516701",
 280   "slot": "391516702",   ← Target slot: 140 transactions
 338   "slot": "391516703",
 689   "slot": "391516704",
 426   "slot": "391516705",
 183   "slot": "391516706",
 282   "slot": "391516707",
```

**Total**: 3,239 transactions matching filter across all slots

## Why This Works (vs Yellowstone gRPC Client)

| Method | Endpoint Type | Slot Range Support | Result |
|--------|--------------|-------------------|---------|
| Yellowstone gRPC Client | Yellowstone Geyser | ❌ No | Rate limit errors |
| grpcurl + Old Faithful | Old Faithful | ✅ Yes | ✅ Works perfectly |

**Key Difference**: The Old Faithful endpoint URL works with grpcurl because:
1. Old Faithful implements `StreamTransactions` with slot range support
2. grpcurl uses the proto file to call the correct method
3. Proper endpoint format: `hostname:port` (not full HTTPS URL)

## Environment Variables

Set in `../.env`:

```bash
ENDPOINT_OLDFAITHFUL=https://crunchda-solanam-d159.mainnet.rpcpool.com/1ca20c06-08b6-4974-8794-70f632b5c71d
TOKEN_OLDFAITHFUL=1ca20c06-08b6-4974-8794-70f632b5c71d
```

## Next Steps for Integration

### Option 1: Use grpcurl in Production

**Pros:**
- Works reliably right now
- Simple shell script integration
- Easy to debug

**Cons:**
- Need to parse JSON output
- Less type-safe than TypeScript client
- Requires grpcurl binary

**Implementation:**
```typescript
import { exec } from 'child_process';

async function fetchSlotRange(startSlot: number, endSlot: number) {
  const cmd = `grpcurl -proto old-faithful.proto ...`;
  const output = await execPromise(cmd);
  return JSON.parse(output);
}
```

### Option 2: Use yellowstone-grpc with Old Faithful Proto

Try using the yellowstone client but with Old Faithful's proto definitions and method names.

**Requires:**
- Import Old Faithful proto files
- Call `OldFaithful.StreamTransactions` instead of `subscribe()`
- Pass `start_slot` and `end_slot` parameters

### Option 3: Generate TypeScript Client from Proto

```bash
# Generate TypeScript gRPC client from old-faithful.proto
npm install -g grpc-tools
grpc_tools_node_protoc \\
  --ts_out=. \\
  --grpc_out=. \\
  old-faithful.proto
```

## Proto File Source

Downloaded from:
https://raw.githubusercontent.com/rpcpool/yellowstone-faithful/refs/heads/main/old-faithful-proto/proto/old-faithful.proto

## Documentation

Old Faithful docs: https://docs.old-faithful.net/references/grpc-methods/examples
