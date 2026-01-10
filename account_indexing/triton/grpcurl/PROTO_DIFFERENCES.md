# Why Yellowstone Client Doesn't Work with Old Faithful

## The Problem

The `@triton-one/yellowstone-grpc` package **cannot** be used with Old Faithful endpoints because they use completely different gRPC service definitions.

## Different Services

### Yellowstone Geyser (Triton client)
```protobuf
service Geyser {
  rpc Subscribe(stream SubscribeRequest) returns (stream SubscribeUpdate);
  rpc Ping(PingRequest) returns (PongResponse);
}
```

**Purpose**: Real-time blockchain data streaming
**Package**: `@triton-one/yellowstone-grpc`
**Methods**: `subscribe()`, `ping()`
**Use case**: Live transaction monitoring

### Old Faithful (Custom client)
```protobuf
service OldFaithful {
  rpc GetVersion(VersionRequest) returns (VersionResponse);
  rpc GetBlock(BlockRequest) returns (BlockResponse);
  rpc GetTransaction(TransactionRequest) returns (TransactionResponse);
  rpc StreamBlocks(StreamBlocksRequest) returns (stream BlockResponse);
  rpc StreamTransactions(StreamTransactionsRequest) returns (stream TransactionResponse);
}
```

**Purpose**: Historical blockchain data with slot ranges
**Package**: Native `@grpc/grpc-js` with `old-faithful.proto`
**Methods**: `StreamTransactions()`, `StreamBlocks()`, `GetTransaction()`
**Use case**: Historical data fetching, backfilling, slot range queries

## Why grpcurl Works

`grpcurl` is a generic gRPC client that can call **any** gRPC service as long as you provide the proto definition. It doesn't care about the service name or methods - it reads them from the proto file.

```bash
grpcurl \
  -proto old-faithful.proto \  # ← Uses Old Faithful proto
  -H "x-token: $TOKEN" \
  -d '{"start_slot": 391516697, "end_slot": 391516707, "filter": {...}}' \
  $ENDPOINT \
  OldFaithful.OldFaithful/StreamTransactions  # ← Calls Old Faithful service
```

## Why Yellowstone Client Doesn't Work

The `@triton-one/yellowstone-grpc` package has **hardcoded** Yellowstone Geyser proto definitions. When you try to connect to an Old Faithful endpoint, it attempts to call methods like `Geyser.Subscribe` which **don't exist** on Old Faithful servers.

```typescript
// This tries to call: Geyser.Subscribe
const stream = client.subscribe({...});  // ❌ Method not found!
```

## The Solution: Native Node.js Client

We created a Node.js client using native gRPC libraries that loads the Old Faithful proto file directly:

```typescript
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';

// Load Old Faithful proto
const packageDefinition = protoLoader.loadSync('old-faithful.proto', {...});
const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);
const OldFaithful = protoDescriptor.OldFaithful;

// Create client
const client = new OldFaithful.OldFaithful(ENDPOINT, credentials);

// Call Old Faithful methods
client.StreamTransactions(request, ...);  // ✅ Works!
```

## Files

| File | Purpose |
|------|---------|
| `old-faithful.proto` | Proto definition for Old Faithful gRPC service |
| `old-faithful-client.ts` | Reusable Node.js client for Old Faithful |
| `old-faithful-example.ts` | Example usage showing transaction fetching |

## Comparison

| Feature | Yellowstone (`@triton-one/yellowstone-grpc`) | Old Faithful (Native client) |
|---------|---------------------------------------------|------------------------------|
| **Service** | `Geyser` | `OldFaithful` |
| **Data Type** | Real-time streaming | Historical with slot ranges |
| **Slot Ranges** | ❌ No (`start_slot`/`end_slot` not supported) | ✅ Yes |
| **Backfilling** | ❌ Not designed for this | ✅ Perfect for backfilling |
| **Filter Types** | Subscribe filters | `account_required`, `account_include`, `vote`, `failed` |
| **Works with Old Faithful** | ❌ No | ✅ Yes |

## Key Insight: Filter Semantics

Even when calling the correct service, filter behavior matters:

```typescript
// ❌ account_include: Loose matching (returns 4,239 txs, only 1 relevant)
filter: {
  account_include: ["CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"]
}

// ✅ account_required: Strict matching (returns 1 tx, 100% relevant)
filter: {
  account_required: ["CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"]
}
```

## Usage Example

```typescript
import { streamTransactions } from './old-faithful-client';

streamTransactions(
  {
    start_slot: 391516697,
    end_slot: 391516707,
    filter: {
      account_required: ["CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"]
    }
  },
  (data) => {
    console.log("Transaction received:", data.slot);
    // Decode base64 transaction data
    const txBuffer = Buffer.from(data.transaction.transaction, 'base64');
    // ... process transaction
  },
  () => console.log("Stream ended"),
  (error) => console.error("Error:", error)
);
```

## Conclusion

- **Yellowstone client** = Designed for Yellowstone Geyser (real-time)
- **Old Faithful** = Different gRPC service (historical)
- **Solution** = Use native `@grpc/grpc-js` with `old-faithful.proto`
- **Works perfectly** = Just like grpcurl, but in Node.js!
