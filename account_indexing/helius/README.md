# Helius Webhook Service for CrunchDAO

A TypeScript service for consuming [Helius webhooks](https://docs.helius.dev/webhooks) to monitor CrunchDAO Coordinator Program transactions in real-time on Solana.

## Features

- **Type-Safe**: Comprehensive TypeScript types for Coordinator program instructions and events
- **Instruction Handlers**: Register handlers for specific Coordinator instructions (CREATE_CRUNCH, UPSERT_MODEL, etc.)
- **Event Extraction**: Parse Anchor program events from transaction logs
- **Balance Tracking**: Extract SOL and token balance changes from transactions
- **Production-Ready**: Built with Express, includes error handling and authentication
- **Program-Specific**: Designed specifically for CrunchDAO Coordinator program monitoring

## Installation

```bash
npm install
# or
yarn install
```

## Quick Start

### Basic Usage

```typescript
import {
  HeliusWebhookService,
  CoordinatorInstruction,
  COORDINATOR_PROGRAM_ID,
} from './src';

// Create webhook service
const service = new HeliusWebhookService({
  port: 3000,
  path: '/webhook',
  authToken: process.env.WEBHOOK_AUTH_TOKEN,
  programId: COORDINATOR_PROGRAM_ID,
});

// Handle specific instructions
service.onInstruction(CoordinatorInstruction.CREATE_CRUNCH, (payload) => {
  console.log('New Crunch created!');
  console.log(`Signature: ${payload.transaction.signatures[0]}`);
});

service.onInstruction(CoordinatorInstruction.UPSERT_MODEL, (payload) => {
  console.log('Model upserted!');
});

// Handle all instructions
service.onInstruction('all', (payload) => {
  console.log('Coordinator instruction executed');
});

// Start the service
await service.start();
```

## Configuration

The service accepts the following configuration options:

```typescript
interface HeliusWebhookServiceConfig {
  port?: number;           // Default: 3000
  path?: string;           // Default: '/webhook'
  authToken?: string;      // Optional: Bearer token for authentication
  logRequests?: boolean;   // Default: true
  programId?: string;      // Default: COORDINATOR_PROGRAM_ID
}
```

### Environment Variables

Create a `.env` file based on `.env.example`:

```bash
WEBHOOK_PORT=3000
WEBHOOK_PATH=/webhook
WEBHOOK_AUTH_TOKEN=your-secret-token
COORDINATOR_PROGRAM_ID=CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN
```

## Coordinator Program Instructions

The service automatically detects and routes the following Coordinator instructions:

### Admin Instructions
- `INIT_CONFIG`
- `PROPOSE_COORDINATOR_AUTHORITY`
- `ACCEPT_COORDINATOR_AUTHORITY`
- `UPDATE_BURN_MARGIN_PERCENTAGE`
- `UPDATE_FOUNDATION_MARGIN_PERCENTAGE`
- `UPDATE_FOUNDATION_WALLET`
- `UPDATE_BURN_WALLET`
- `UPDATE_CLAIM_EXPIRY_SECONDS`
- `INIT_CRUNCH_REGISTRATION_STATE`
- `RESET_CRUNCH_CRUNCHERS`

### Coordinator Instructions
- `REGISTER_COORDINATOR`
- `APPROVE_COORDINATOR`
- `REJECT_COORDINATOR`
- `COORDINATOR_FOUNDATION_TAKEOVER`
- `DRAIN_USDC`

### Cruncher Instructions
- `CREATE_CRUNCHER`
- `RESET_HOTKEY`

### Crunch Instructions
- `CREATE_CRUNCH`
- `START_CRUNCH`
- `END_CRUNCH`
- `REGISTER_CRUNCHER`
- `PAYOUT_MARGIN`

### Model Instructions
- `SETUP_CRUNCH_MODELS`
- `SETUP_CRUNCH_MODELS_ZEROCOPY`
- `ADD_MODEL`
- `ADD_OR_UPDATE_MODEL`
- `UPSERT_MODEL`

### Checkpoint Instructions
- `CHECKPOINT_INITIALIZE`
- `CHECKPOINT_ADD_PRIZES`
- `CHECKPOINT_CLAIM`

## Coordinator Program Events

The service can extract the following events from transaction logs:

- `CrunchUpdated`
- `CrunchStarted`
- `CrunchEnded`
- `CrunchPaidout`
- `CruncherWalletPaidout`
- `CruncherMarginsPaidout`

## Utility Functions

### Transaction Analysis

```typescript
import {
  isSuccessfulTransaction,
  extractInstructionName,
  extractEvents,
  involvesProgramId,
} from './src';

// Check transaction success
const success = isSuccessfulTransaction(payload);

// Extract instruction name
const instruction = extractInstructionName(payload);

// Extract emitted events
const events = extractEvents(payload);

// Check if transaction involves specific program
const involvesCoordinator = involvesProgramId(payload, COORDINATOR_PROGRAM_ID);
```

### Balance Analysis

```typescript
import {
  getAllBalanceChanges,
  getAccountBalanceChange,
  getTokenBalanceChanges,
} from './src';

// Get all SOL balance changes
const balanceChanges = getAllBalanceChanges(payload);

// Get balance change for specific account
const change = getAccountBalanceChange(payload, 'ACCOUNT_ADDRESS');

// Get token balance changes
const tokenChanges = getTokenBalanceChanges(payload);
```

### Formatting

```typescript
import {
  lamportsToSOL,
  formatTimestamp,
  getExplorerLink,
  logPayload,
} from './src';

// Convert lamports to SOL
const sol = lamportsToSOL(1000000000);  // 1.0 SOL

// Format timestamp
const dateStr = formatTimestamp(1704067200);

// Get Solana Explorer link
const link = getExplorerLink(signature, 'mainnet');

// Log formatted payload
logPayload(payload);
```

## Examples

### Track Crunch Lifecycle

```typescript
import {
  HeliusWebhookService,
  CoordinatorInstruction,
  CoordinatorEvent,
  extractEvents,
} from './src';

const service = new HeliusWebhookService();

service.onInstruction(CoordinatorInstruction.START_CRUNCH, (payload) => {
  const events = extractEvents(payload);
  if (events.includes(CoordinatorEvent.CRUNCH_STARTED)) {
    console.log('Crunch officially started!');
  }
});

service.onInstruction(CoordinatorInstruction.END_CRUNCH, (payload) => {
  const events = extractEvents(payload);
  if (events.includes(CoordinatorEvent.CRUNCH_ENDED)) {
    console.log('Crunch officially ended!');
  }
});

await service.start();
```

### Monitor Model Upserts

```typescript
service.onInstruction(CoordinatorInstruction.UPSERT_MODEL, (payload) => {
  const signature = payload.transaction.signatures[0];
  const accounts = payload.transaction.message.accountKeys;

  console.log(`Model upserted: ${signature}`);
  console.log(`Accounts involved: ${accounts.length}`);

  // Extract and process model data from account data
  // ...
});
```

### Track Checkpoint Claims

```typescript
import {
  CoordinatorInstruction,
  getTokenBalanceChanges,
} from './src';

service.onInstruction(CoordinatorInstruction.CHECKPOINT_CLAIM, (payload) => {
  const tokenChanges = getTokenBalanceChanges(payload);

  console.log('Checkpoint claimed!');
  tokenChanges.forEach((change) => {
    console.log(`Token: ${change.mint}`);
    console.log(`Amount: ${change.change}`);
  });
});
```

### Complete Examples

See the `examples/` directory for complete examples:

- **[basic-usage.ts](examples/basic-usage.ts)**: Simple webhook handling for Coordinator instructions
- **[coordinator-tracking.ts](examples/coordinator-tracking.ts)**: Comprehensive tracking of crunch lifecycle, models, and checkpoints
- **[database-integration.ts](examples/database-integration.ts)**: Store webhook data in a database

### Running Examples

```bash
# Build the project
npm run build

# Run an example
npm run dev examples/coordinator-tracking.ts
```

## Setting Up Helius Webhooks

### 1. Create a Webhook via Helius Dashboard

Visit [Helius Dashboard](https://dev.helius.xyz/) and create a new webhook:

- **Webhook Type**: Raw (recommended for program-specific monitoring)
- **Account Addresses**: Add your Coordinator program-related accounts
- **Webhook URL**: Your publicly accessible endpoint

### 2. Create a Webhook via API

```bash
curl -X POST "https://api.helius.xyz/v0/webhooks?api-key=YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "webhookURL": "https://your-domain.com/webhook",
    "accountAddresses": ["YOUR_COORDINATOR_ACCOUNT"],
    "webhookType": "raw",
    "authHeader": "Bearer your-secret-token"
  }'
```

### 3. Test Locally with ngrok

```bash
# Start your service
npm run dev

# In another terminal, expose it publicly
ngrok http 3000

# Use the ngrok URL as your webhookURL
https://abc123.ngrok.io/webhook
```

## API Reference

### HeliusWebhookService

#### Constructor

```typescript
new HeliusWebhookService(config?: HeliusWebhookServiceConfig)
```

#### Methods

- `onWebhook(handler: WebhookHandler): void`
  Handle all transactions involving the target program

- `onInstruction(instruction: CoordinatorInstruction | 'all', handler: InstructionHandler): void`
  Handle specific Coordinator instructions

- `start(): Promise<void>`
  Start the webhook service

- `getApp(): Express`
  Get the Express app instance for custom middleware

## Development

```bash
# Install dependencies
npm install

# Build TypeScript
npm run build

# Run in development mode
npm run dev examples/basic-usage.ts

# Test
npm test
```

## Production Considerations

### Security
1. **Authentication**: Always use `authToken` in production
2. **HTTPS**: Deploy behind a reverse proxy with SSL/TLS
3. **Rate Limiting**: Implement rate limiting to prevent abuse

### Performance
1. **Database Connection Pooling**: Use connection pools for database operations
2. **Message Queue**: Consider using Redis or RabbitMQ for high-volume webhooks
3. **Error Recovery**: Implement retry logic for failed webhook processing

### Monitoring
1. **Logging**: Use structured logging (e.g., Winston, Pino)
2. **Metrics**: Track webhook delivery success/failure rates
3. **Alerting**: Set up alerts for webhook endpoint downtime

### Scaling
```typescript
// Example: Use a message queue for processing
service.onWebhook(async (payload) => {
  // Push to queue instead of processing immediately
  await messageQueue.push({
    signature: payload.transaction.signatures[0],
    instruction: extractInstructionName(payload),
    payload,
  });
});
```

## Architecture

### How It Works

1. **Webhook Reception**: Helius sends raw transaction data to your endpoint
2. **Program Filtering**: Service checks if transaction involves Coordinator program
3. **Instruction Extraction**: Parses instruction name from Anchor program logs
4. **Handler Execution**: Calls registered handlers for the instruction
5. **Event Processing**: Extracts and processes emitted events

### Instruction Detection

The service detects instructions by parsing Anchor's log format:
```
Program log: Instruction: StartCrunch
```

The service converts PascalCase to camelCase and matches against `CoordinatorInstruction` enum values.

## TypeScript Types

All types are fully typed and exported:

```typescript
import {
  RawWebhookPayload,
  CoordinatorInstruction,
  CoordinatorEvent,
  WebhookHandler,
  InstructionHandler,
  TransactionMeta,
  CompiledInstruction,
  // ... and many more
} from './src';
```

## Troubleshooting

### Webhook not receiving data
- Verify webhook URL is publicly accessible
- Check auth token matches between Helius and your service
- Ensure Helius webhook is configured for correct accounts

### Instruction not detected
- Verify transaction involves Coordinator program
- Check that Anchor is logging instruction names
- Use `logPayload()` to inspect raw log messages

### High memory usage
- Implement message queue for async processing
- Add rate limiting
- Reduce logging verbosity in production

## Resources

- [Helius Webhooks Documentation](https://docs.helius.dev/webhooks)
- [Helius SDK](https://github.com/helius-labs/helius-sdk)
- [CrunchDAO Protocol](https://github.com/crunchdao/crunchdao-protocol)
- [Anchor Framework](https://www.anchor-lang.com/)

## License

MIT
