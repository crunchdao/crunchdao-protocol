# CrunchDAO Protocol Indexer (CPI)

NestJS-based indexer service for the CrunchDAO Coordinator Solana program.

## Architecture

The indexer follows a **three-stage pipeline** pattern:

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Ingestion  │────▶│   Decode    │────▶│   Storage   │
│   Service   │     │   Service   │     │   Service   │
└─────────────┘     └─────────────┘     └─────────────┘
      │                   │                     │
      │                   │                     │
   Helius          Anchor IDL            PostgreSQL
 getProgramAccounts  BorshCoder          TypeORM
```

### Pipeline Stages

1. **Ingestion Service** - Fetches raw account data from Helius API
   - Historical backfill: `getProgramAccountsV2` with pagination
   - Real-time sync: Incremental updates using `changedSinceSlot`
   - Handles up to 10,000 accounts per page

2. **Decode Service** - Decodes raw account data using Anchor IDL
   - Loads Coordinator program IDL
   - Uses `BorshAccountsCoder` to deserialize accounts
   - Identifies account types (Coordinator, Crunch, Model, etc.)
   - Serializes BNs and PublicKeys to strings

3. **Storage Service** - Persists decoded data to PostgreSQL
   - Maps decoded accounts to TypeORM entities
   - Handles upserts (insert or update)
   - Tracks sync progress in `slots_processed` table
   - Supports all account types from the Coordinator program

### Service Types

**Historical Backfill**
- Fetches all program accounts at once
- Use for initial database population
- Endpoint: `POST /indexer/backfill`

**Real-time Sync**
- Fetches only accounts changed since last sync
- Use for ongoing updates
- Endpoint: `POST /indexer/sync`
- Can be automated with cron (every 5 minutes)

## Setup

### 1. Install Dependencies

```bash
cd account_indexing/CPI
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

Required variables:
```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=boris  # or your db user
DB_PASSWORD=postgres
DB_DATABASE=crunchdao

# Solana
SOLANA_CLUSTER=devnet
COORDINATOR_PROGRAM_ID=CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN

# Helius
HELIUS_API_KEY=your-helius-api-key-here

# Indexer Configuration
BACKFILL_ENABLED=true
BACKFILL_BATCH_SIZE=1000
SYNC_INTERVAL_MS=300000  # 5 minutes
ENABLE_DECODING=true
```

### 3. Create Database Schema

Apply the schema migration:

```bash
psql -d crunchdao -f ../migrate_slots_processed.sql
psql -d crunchdao -f ../schema.sql
```

Or use TypeORM sync (development only):
```bash
npm run schema:sync
```

### 4. Copy Coordinator IDL

The Coordinator IDL should be at `./idl/coordinator.json`. If not, copy it:

```bash
mkdir -p idl
cp ../../target/idl/coordinator.json idl/
```

## Usage

### Start the Service

```bash
# Development (watch mode)
npm run start:dev

# Production
npm run build
npm run start:prod
```

The service will start on port 3000 (configurable via `PORT` env var).

### API Endpoints

#### Get Status
```bash
GET http://localhost:3000/indexer/status
```

Returns:
```json
{
  "isRunning": false,
  "lastSync": "2025-01-09T17:00:00.000Z",
  "decodeServiceReady": true,
  "accountTypes": ["Coordinator", "Cruncher", "Crunch", "Model", "Checkpoint", "CheckpointPrize"],
  "programId": "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN"
}
```

#### Run Full Backfill
```bash
POST http://localhost:3000/indexer/backfill
```

Fetches all historical accounts and populates the database.

#### Run Incremental Sync
```bash
POST http://localhost:3000/indexer/sync

# Or sync from specific slot
POST http://localhost:3000/indexer/sync?slot=12345678
```

Fetches only accounts changed since last sync.

### Manual Execution

You can also trigger indexing programmatically:

```typescript
import { IndexerService } from './indexer/services/indexer.service';

// Full backfill
const stats = await indexerService.runBackfill();
console.log(`Stored ${stats.stored} accounts in ${stats.durationMs}ms`);

// Incremental sync
const stats = await indexerService.runIncrementalSync();
```

## Performance

Based on 1,566 accounts (devnet):

| Operation | Time | Per Account |
|-----------|------|-------------|
| Fetch (Helius) | ~1-2s | ~1ms |
| Decode (Anchor) | ~0.5-1s | ~0.3-0.6ms |
| Storage (PostgreSQL) | ~2-3s | ~1-2ms |
| **Total** | **~4-6s** | **~2.5-4ms** |

For larger datasets (100k+ accounts):
- Enable batch inserts in StorageService
- Consider parallel decoding with worker threads
- Use database connection pooling

## Database Schema

### Core Tables
- `coordinator` - Coordinator authority and configuration
- `cruncher` - Competition participants
- `crunch` - Competition instances
- `model` - Model submissions
- `checkpoint` - Prize distribution checkpoints
- `checkpoint_prize` - Individual prizes

### Metadata Tables
- `slots_processed` - Tracks sync progress per process
- `events` - Transactional outbox for event publishing

### Junction Tables
- `cruncher_crunch` - Many-to-many: crunchers ↔ crunches
- `crunch_models` - Many-to-many: crunches ↔ models

## Monitoring

### Check Sync Progress

```sql
SELECT * FROM slots_processed WHERE process = 'helius_backfill';
```

### View Account Counts

```sql
SELECT
  (SELECT COUNT(*) FROM coordinator) as coordinators,
  (SELECT COUNT(*) FROM cruncher) as crunchers,
  (SELECT COUNT(*) FROM crunch) as crunches,
  (SELECT COUNT(*) FROM model) as models,
  (SELECT COUNT(*) FROM checkpoint) as checkpoints;
```

### Recent Syncs

```sql
SELECT * FROM events
WHERE event_type LIKE '%sync%'
ORDER BY created_at DESC
LIMIT 10;
```

## Development

### Project Structure

```
src/
├── database/
│   ├── entities/           # TypeORM entities
│   │   ├── coordinator.entity.ts
│   │   ├── crunch.entity.ts
│   │   └── ...
│   └── database.module.ts
├── indexer/
│   ├── services/
│   │   ├── ingestion.service.ts   # Fetch from Helius
│   │   ├── decode.service.ts      # Decode with Anchor
│   │   ├── storage.service.ts     # Store in database
│   │   └── indexer.service.ts     # Orchestrate pipeline
│   ├── indexer.controller.ts      # API endpoints
│   └── indexer.module.ts          # NestJS module
├── app.module.ts
└── main.ts
```

### Adding New Account Types

1. Add entity in `database/entities/`
2. Update `database.module.ts` to include entity
3. Add storage handler in `storage.service.ts`
4. Rebuild IDL if program changed

### Testing

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Coverage
npm run test:cov
```

## Troubleshooting

### "IDL not loaded" error
- Ensure `idl/coordinator.json` exists
- Check file permissions
- Verify IDL is valid JSON

### "Cannot decode account" warnings
- Account may be from different program
- IDL may be outdated (rebuild with `anchor build`)
- Check discriminator matches expected value

### Database connection errors
- Verify PostgreSQL is running
- Check credentials in `.env`
- Ensure database `crunchdao` exists

### Slow performance
- Check Helius API rate limits
- Verify database indexes are created
- Consider batch operations for large datasets

## Next Steps

1. Set up real-time ingestion with Helius webhooks
2. Add event publishing for downstream consumers
3. Implement retry logic for failed operations
4. Add monitoring and alerting (Prometheus/Grafana)
5. Set up CI/CD for automated deployments
