# Solana Account to PostgreSQL Database Migration Design

## Overview

This document describes the mapping between Solana program accounts (on-chain data structures) and PostgreSQL database tables for the CrunchDAO Coordinator Protocol indexer.

**Program ID:** `CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN`

## Database Table to Data Source Mapping

### Tables WITH address field (Direct Solana Accounts)

These tables represent Solana accounts that have their own on-chain addresses. The `address` column stores the account's Pubkey.

| Table | Solana Account Type | Source File | Data Source |
|---|---|---|---|
| **coordinator** | `Coordinator` | `programs/coordinator/src/state/coordinator.rs` | Direct account indexing |
| **cruncher** | `Cruncher` | `programs/coordinator/src/state/cruncher.rs` | Direct account indexing |
| **crunch** | `Crunch` | `programs/coordinator/src/state/crunch.rs` | Direct account indexing |
| **model** | `Model` | `programs/coordinator/src/state/model.rs` | Direct account indexing |
| **checkpoint** | `Checkpoint` | `programs_shared/src/checkpoint.rs` | Direct account indexing |

### Tables WITHOUT address field (Derived/Nested Data)

These tables do NOT represent separate Solana accounts. They are derived from nested data structures or transaction events.

| Table | Data Source | Parent/Source | Extraction Method |
|---|---|---|---|
| **checkpoint_prize** | `Checkpoint.prizes: Vec<CheckpointPrize>` | Nested array in `Checkpoint` account | Extract from `prizes` array when indexing Checkpoint |
| **crunch_models** | `CrunchModels.models: Vec<ActiveModel>` | Nested array in `CrunchModels` account | Extract from `models` array when indexing CrunchModels |
| **cruncher_crunch** | `CheckpointClaimRecord` account (backfill) + `register_cruncher` transactions (real-time) | PDA derived from cruncher+crunch addresses | **Backfill:** Derive PDA and fetch CheckpointClaimRecord for each cruncher+crunch pair<br>**Real-time:** Parse `register_cruncher` instruction calls |
| **slots_processed** | Indexer metadata | Indexer process state | Written by indexer for progress tracking |
| **events** | Transactional outbox | Application events | Written by indexer for event publishing |

## Account Type Classifications

### 1. Top-Level Accounts (Direct Indexing)

These account types exist as independent Solana accounts with their own addresses and should be indexed directly.

| Account Type | Has Address | Indexed | Table | Notes |
|---|---|---|---|---|
| **Coordinator** | ✅ Yes | ✅ Yes | `coordinator` | Main coordinator account |
| **Cruncher** | ✅ Yes | ✅ Yes | `cruncher` | Participant/competitor account |
| **Crunch** | ✅ Yes | ✅ Yes | `crunch` | Competition instance |
| **Model** | ✅ Yes | ✅ Yes | `model` | Submitted model |
| **Checkpoint** | ✅ Yes | ✅ Yes | `checkpoint` | Checkpoint for prize distribution |
| **CrunchModels** | ✅ Yes | ⚠️ Partial | Extract `models` array → `crunch_models` table | Container account for active models list |

### 2. Nested Data Structures (Array Elements)

These are **not** separate accounts on-chain but exist as array elements inside parent accounts.

#### 2.1 CheckpointPrize

**Source:** `programs_shared/src/checkpoint.rs`
```rust
pub struct Checkpoint {
    pub prizes: Vec<CheckpointPrize>,  // Array of prizes (max 920)
    // ...
}

pub struct CheckpointPrize {
    pub prize: u64,
    pub cruncher_index: u16,  // Index, not address!
    pub claimed: bool,
}
```

**Database Mapping:**
- **Table:** `checkpoint_prize` (**NO address column** - not a Solana account!)
- **Parent Account:** `Checkpoint` (has address)
- **Relationship:** One Checkpoint → Many CheckpointPrizes
- **Key Strategy:**
  - Primary key: UUID (auto-generated)
  - Foreign key: `checkpoint_id` (references `checkpoint.id`, NOT address)
  - Unique composite: `(checkpoint_id, cruncher_index)`
  - **IMPORTANT:** CheckpointPrize is NOT a Solana account - it's an array element
  - Need to **extract** prizes array from decoded Checkpoint account

**Migration Strategy:**
```typescript
// When indexing a Checkpoint account:
const checkpoint = decode(checkpointAccount);

// 1. Store the Checkpoint account (has address)
const checkpointEntity = await db.checkpoint.upsert({
  address: checkpointAccount.address,
  index: checkpoint.index,
  status: checkpoint.status,
  crunch_id: crunchEntity.id, // FK to crunch.id
});

// 2. Extract and store prizes array (NO address - nested data)
for (const prize of checkpoint.prizes || []) {
  await db.checkpoint_prize.upsert({
    checkpoint_id: checkpointEntity.id,  // FK to checkpoint.id
    cruncher_index: prize.cruncher_index, // u16 index
    prize: prize.prize,
    claimed: prize.claimed,
  });
}
```

#### 2.2 CrunchModels (ActiveModel Array)

**Source:** `programs/coordinator/src/state/crunch_models.rs`
```rust
pub struct CrunchModels {
    pub crunch_id: Pubkey,
    pub models: Vec<ActiveModel>,  // Array of active models (max 290)
    // ...
}

pub struct ActiveModel {
    pub model_key: Pubkey,          // Address of the Model account
    pub desired_state: DesiredState, // START/STOP
    pub cruncher_index: u16,         // Index, not address!
}
```

**Database Mapping:**
- **Table:** `crunch_models` (**NO address column** - not a Solana account!)
- **Parent Account:** `CrunchModels` (has address - but we don't store it in crunch_models table)
- **Relationship:** Tracks which models are active in which crunch (many-to-many)
- **Key Strategy:**
  - Primary key: UUID (auto-generated)
  - Foreign keys: `crunch_id` (references `crunch.id`), `model_id` (references `model.id`)
  - Unique composite: `(crunch_id, model_id, cruncher_index)`
  - **IMPORTANT:** ActiveModel is NOT a Solana account - it's an array element from `CrunchModels.models`
  - Array elements extracted from `models` field

**Migration Strategy:**
```typescript
// When indexing a CrunchModels account:
const crunchModels = decode(crunchModelsAccount);

// CrunchModels IS a Solana account (has address)
// But we don't create a table for it - we only extract the models array

// Extract and store models array (NO address - nested data)
for (const activeModel of crunchModels.models || []) {
  // Look up entity IDs from addresses
  const crunchEntity = await db.crunch.findByAddress(crunchModels.crunch_id);
  const modelEntity = await db.model.findByAddress(activeModel.model_key);

  await db.crunch_models.upsert({
    crunch_id: crunchEntity.id,              // FK to crunch.id
    model_id: modelEntity.id,                // FK to model.id
    cruncher_index: activeModel.cruncher_index, // u16 index
    desired_state: activeModel.desired_state,   // START or STOP
  });
}
```

### 3. Registry/Counter Accounts (Skip Indexing)

These accounts are used for on-chain state management but don't need database indexing.

#### 3.1 CrunchRegistrationState

**Source:** `programs/coordinator/src/state/crunch.rs`
```rust
pub struct CrunchRegistrationState {
    pub bump: u8,
    pub crunch: Pubkey,
    pub next_index: u16,  // Counter for next cruncher index
}
```

**Purpose:** Tracks the next available cruncher index for a crunch
**Indexed:** ❌ No - used on-chain only for registration
**Reason:** This is operational state, not historical data we need to query

#### 3.2 CheckpointClaimRecord

**Source:** `programs_shared/src/checkpoint.rs`
```rust
#[account]
pub struct CheckpointClaimRecord {
    pub cruncher_index: u16,       // ⭐ Critical for indexer!
    pub crunch: Pubkey,
    pub checkpoint_index: u16,     // Pointer to last claimed checkpoint
    pub bump: u8,
}

// PDA seeds: ["payout_checkpoint_claim_record", crunch_address, cruncher_address]
```

**Purpose:** Tracks which checkpoint a cruncher has claimed up to (cursor/pointer)

**Indexed:** ✅ **YES - but indirectly for `cruncher_crunch` table!**

**Dual Purpose:**
1. **On-chain:** Stores the last claimed checkpoint index (operational cursor)
2. **For indexer:** Provides `cruncher_index` ↔ `cruncher_address` mapping

**Why we use it:**
- Created during `register_cruncher` for every cruncher registration
- PDA is **derivable** from `[seed, crunch_address, cruncher_address]`
- Contains the `cruncher_index` field needed to populate `cruncher_crunch` table
- Perfect for **historical backfill** - no need to parse transaction logs!
- Exists for all registered crunchers on-chain

**Usage:** See section 4.1 for detailed migration strategy

#### 3.3 CoordinatorConfig

**Purpose:** Program configuration
**Indexed:** ❌ No - single config account
**Reason:** Can be fetched on-demand, rarely changes

#### 3.4 CrunchModelsConfig

**Purpose:** Configuration for crunch models zero-copy account
**Indexed:** ❌ No - operational config

#### 3.5 CrunchModelsZeroCopy

**Purpose:** Zero-copy alternative storage for large model arrays
**Indexed:** ⚠️ Potentially - if used instead of `CrunchModels`
**Reason:** Same data as `CrunchModels`, but stored differently

#### 3.6 SmpHotkey

**Purpose:** Unknown (possibly related to staking or validator)
**Indexed:** ❌ No

### 4. Junction Tables (Many-to-Many Relationships)

#### 4.1 cruncher_crunch (Cruncher ↔ Crunch Registration)

**Data Source:** `CheckpointClaimRecord` account (for historical backfill) + `register_cruncher` transactions (for real-time updates)

**Database Purpose:** Track which crunchers are registered for which crunches, including the cruncher_index mapping

**CheckpointClaimRecord Structure:**
```rust
#[account]
pub struct CheckpointClaimRecord {
    pub cruncher_index: u16,      // Index we need for mapping!
    pub crunch: Pubkey,            // Which crunch
    pub checkpoint_index: u16,     // Last claimed checkpoint (cursor)
    pub bump: u8,
}

// PDA seeds: ["payout_checkpoint_claim_record", crunch_address, cruncher_address]
```

**Why CheckpointClaimRecord?**
- Created during `register_cruncher` instruction for every cruncher registration
- PDA derivable from known data: `[seed, crunch_address, cruncher_address]`
- Contains the critical `cruncher_index` field that maps index ↔ address
- Exists for all historical registrations (perfect for backfill!)

**Migration Strategy:**

**For Historical Backfill: Use CheckpointClaimRecord PDA**
```typescript
// When indexing a Cruncher account during backfill:
async function indexCruncherWithRegistrations(cruncherAccount: Account) {
  // 1. Store the Cruncher account
  const cruncherEntity = await db.cruncher.upsert({
    address: cruncherAccount.address,
    wallet: cruncher.wallet,
    name: cruncher.name,
  });

  // 2. For each Crunch, derive and fetch CheckpointClaimRecord PDA
  const crunches = await db.crunch.findAll();

  for (const crunch of crunches) {
    // Derive PDA using known seeds
    const [claimRecordAddress] = PublicKey.findProgramAddressSync(
      [
        Buffer.from("payout_checkpoint_claim_record"),  // seed constant
        crunch.address.toBuffer(),                      // crunch address
        cruncherAccount.address.toBuffer(),             // cruncher address (we know this!)
      ],
      COORDINATOR_PROGRAM_ID
    );

    // Fetch the account (will be null if cruncher not registered for this crunch)
    const claimRecordAccount = await connection.getAccountInfo(claimRecordAddress);

    if (claimRecordAccount) {
      // Decode to get cruncher_index
      const claimRecord = decode<CheckpointClaimRecord>(claimRecordAccount.data);

      // Store the registration mapping
      await db.cruncher_crunch.upsert({
        cruncher_id: cruncherEntity.id,              // FK to cruncher.id
        crunch_id: crunch.id,                        // FK to crunch.id
        cruncher_index: claimRecord.cruncher_index,  // u16 index from account
      });
    }
  }
}
```

**For Real-Time Updates: Parse register_cruncher Transactions**
```typescript
// When processing new transactions in real-time:
async function handleRegisterCruncherTransaction(tx: Transaction) {
  // Parse instruction accounts and data
  const { cruncher, crunch, checkpointClaimRecord } = parseAccounts(tx);
  const { cruncher_index } = parseInstructionData(tx);

  // Or fetch the newly created CheckpointClaimRecord account
  const claimRecord = await connection.getAccountInfo(checkpointClaimRecord);
  const decoded = decode<CheckpointClaimRecord>(claimRecord.data);

  // Store the registration
  await db.cruncher_crunch.upsert({
    cruncher_id: await getCruncherIdByAddress(cruncher),
    crunch_id: await getCrunchIdByAddress(crunch),
    cruncher_index: decoded.cruncher_index,
    registered_at: tx.blockTime,
  });
}
```

**Key Insight:**
CheckpointClaimRecord serves a **dual purpose**:
1. **On-chain:** Tracks last claimed checkpoint (operational state)
2. **For indexer:** Provides cruncher_index ↔ cruncher_address mapping through PDA derivation!

This eliminates the need to parse all historical transactions for backfill!

## Database Schema Corrections Needed

### Current Issues

1. **checkpoint_prize table:**
   - ❌ Has `address` column - WRONG! It's not a Solana account
   - ❌ Uses `cruncher_address` but should use `cruncher_index`
   - ❌ Uses address-based FK instead of ID-based FK
   - ✅ Should use: FK `checkpoint_id` → `checkpoint.id`, `cruncher_index` INTEGER

2. **crunch_models table:**
   - ❌ Missing `cruncher_index` column
   - ❌ Uses address-based FKs instead of ID-based FKs
   - ✅ Should use: FK `crunch_id` → `crunch.id`, FK `model_id` → `model.id`, `cruncher_index` INTEGER
   - ❌ Does NOT need `crunch_models_address` - we don't store the parent CrunchModels account

3. **cruncher_crunch table:**
   - ❌ No direct account source - needs derived migration from transaction logs
   - ❌ Uses address-based FKs instead of ID-based FKs
   - ✅ Should use: FK `cruncher_id` → `cruncher.id`, FK `crunch_id` → `crunch.id`, `cruncher_index` INTEGER
   - ⚠️ Requires index→address mapping logic from `register_cruncher` transactions

### Proposed Schema Updates

#### checkpoint_prize (CORRECTED)
```sql
CREATE TABLE checkpoint_prize (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  -- NO address column! Not a Solana account!
  checkpoint_id UUID NOT NULL REFERENCES checkpoint(id) ON DELETE CASCADE,  -- FK to checkpoint.id
  cruncher_index INTEGER NOT NULL,  -- u16 from CheckpointPrize struct
  prize BIGINT NOT NULL,
  claimed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(checkpoint_id, cruncher_index)  -- Composite unique constraint
);

-- Indexes for lookups
CREATE INDEX idx_checkpoint_prize_checkpoint ON checkpoint_prize(checkpoint_id);
CREATE INDEX idx_checkpoint_prize_cruncher_index ON checkpoint_prize(cruncher_index);
```

#### crunch_models (CORRECTED)
```sql
CREATE TABLE crunch_models (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  -- NO address column! Not a Solana account!
  -- NO crunch_models_address! We don't store the parent CrunchModels account
  crunch_id UUID NOT NULL REFERENCES crunch(id) ON DELETE CASCADE,      -- FK to crunch.id
  model_id UUID NOT NULL REFERENCES model(id) ON DELETE CASCADE,        -- FK to model.id
  cruncher_index INTEGER NOT NULL,                                      -- u16 from ActiveModel struct
  desired_state desired_state NOT NULL,                                 -- START/STOP enum
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(crunch_id, model_id, cruncher_index)  -- Composite unique constraint
);

-- Indexes for lookups
CREATE INDEX idx_crunch_models_crunch ON crunch_models(crunch_id);
CREATE INDEX idx_crunch_models_model ON crunch_models(model_id);
CREATE INDEX idx_crunch_models_cruncher_index ON crunch_models(cruncher_index);
```

#### cruncher_crunch (CORRECTED - requires index mapping from transactions)
```sql
CREATE TABLE cruncher_crunch (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  -- NO address column! Not a Solana account - derived from transaction logs
  cruncher_id UUID NOT NULL REFERENCES cruncher(id) ON DELETE CASCADE,  -- FK to cruncher.id
  crunch_id UUID NOT NULL REFERENCES crunch(id) ON DELETE CASCADE,      -- FK to crunch.id
  cruncher_index INTEGER NOT NULL,  -- u16 index assigned during registration
  registered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(crunch_id, cruncher_id),      -- One cruncher per crunch
  UNIQUE(crunch_id, cruncher_index)    -- One index per crunch
);

-- Indexes for lookups
CREATE INDEX idx_cruncher_crunch_cruncher ON cruncher_crunch(cruncher_id);
CREATE INDEX idx_cruncher_crunch_crunch ON cruncher_crunch(crunch_id);
CREATE INDEX idx_cruncher_crunch_index ON cruncher_crunch(cruncher_index);
```

## Index to Address Mapping Challenge

### The Problem

Many on-chain accounts use **indexes** (u16) instead of addresses (Pubkey):
- `CheckpointPrize.cruncher_index` → Which cruncher?
- `ActiveModel.cruncher_index` → Which cruncher?
- `CrunchRegistrationState.next_index` → Next available index

But our database queries need **addresses** to establish relationships.

### Solutions

#### Option 1: Parse Registration Transactions
```typescript
// Scan all register_cruncher instruction calls
const registrations = await parseTransactionLogs({
  programId: COORDINATOR_PROGRAM_ID,
  instructionName: 'register_cruncher',
});

registrations.forEach(tx => {
  db.cruncher_crunch.insert({
    crunch_address: tx.accounts.crunch,
    cruncher_address: tx.accounts.cruncher,
    cruncher_index: tx.assignedIndex, // From CrunchRegistrationState
    registered_at: tx.blockTime,
  });
});
```

**Pros:** Complete historical data
**Cons:** Requires parsing all transaction logs

#### Option 2: Build Mapping from Current State
```typescript
// Create index mapping table
CREATE TABLE cruncher_index_mapping (
  crunch_address VARCHAR(44),
  cruncher_index INTEGER,
  cruncher_address VARCHAR(44),
  PRIMARY KEY (crunch_address, cruncher_index)
);

// Populate from CheckpointPrize observations
// When we see a cruncher_index in a prize, we can infer the mapping
// if we also track who claimed it
```

**Pros:** Works with current state
**Cons:** May miss crunchers who never received prizes

#### Option 3: Hybrid Approach (Recommended)
1. Parse registration transactions for complete mapping
2. Store mapping in `cruncher_crunch` table
3. Use for lookups when processing CheckpointPrize and CrunchModels

## Indexer Implementation Checklist

- [ ] **Checkpoint indexing:**
  - [x] Index Checkpoint account (address, status, index, timestamp)
  - [ ] Extract and index `prizes` array as separate rows in `checkpoint_prize`
  - [ ] Use `(checkpoint_address, cruncher_index)` composite key

- [ ] **CrunchModels indexing:**
  - [ ] Index CrunchModels account address
  - [ ] Extract and index `models` array as separate rows in `crunch_models`
  - [ ] Use `(crunch_models_address, model_address, cruncher_index)` composite key

- [ ] **Cruncher-Crunch registration mapping:**
  - [ ] **Historical backfill:** Derive CheckpointClaimRecord PDA for each cruncher+crunch pair
  - [ ] **Real-time updates:** Parse `register_cruncher` transactions
  - [ ] Populate `cruncher_crunch` junction table with cruncher_index mapping

- [ ] **Skip these account types (not needed in database):**
  - [x] CrunchRegistrationState (counter only)
  - [x] CoordinatorConfig (config only)
  - [x] CrunchModelsConfig (config only)
  - [x] SmpHotkey (unknown purpose)

- [ ] **Use these accounts indirectly:**
  - [x] CheckpointClaimRecord (used for deriving cruncher_crunch mapping, not stored directly)

- [ ] **Schema updates:**
  - [ ] Update `checkpoint_prize` to use `cruncher_index` instead of `cruncher_address`
  - [ ] Update `crunch_models` to include parent `crunch_models_address`
  - [ ] Implement `cruncher_crunch` junction table with proper indexes

## Storage Service Updates

```typescript
// Example: Storing Checkpoint with nested prizes
private async storeCheckpoint(address: string, data: any, blocktime: string | null) {
  // 1. Store the checkpoint itself
  await this.dataSource.query(`
    INSERT INTO checkpoint (address, index, checkpoint_status, crunch_address, blocktime, ...)
    VALUES ($1, $2, $3, $4, $5, ...)
    ON CONFLICT (address) DO UPDATE ...
  `, [address, data.index, data.status, data.crunch, blocktime]);

  // 2. Store all prizes from the prizes array
  for (const prize of data.prizes || []) {
    await this.dataSource.query(`
      INSERT INTO checkpoint_prize (checkpoint_address, cruncher_index, prize, claimed, ...)
      VALUES ($1, $2, $3, $4, ...)
      ON CONFLICT (checkpoint_address, cruncher_index) DO UPDATE
        SET prize = EXCLUDED.prize, claimed = EXCLUDED.claimed, updated_at = NOW()
    `, [address, prize.cruncher_index, prize.prize, prize.claimed]);
  }
}

// Example: Storing CrunchModels with nested models array
private async storeCrunchModels(address: string, data: any, blocktime: string | null) {
  // For each model in the models array
  for (const activeModel of data.models || []) {
    await this.dataSource.query(`
      INSERT INTO crunch_models (
        crunch_models_address, crunch_address, model_address,
        cruncher_index, desired_state, blocktime, ...
      )
      VALUES ($1, $2, $3, $4, $5, $6, ...)
      ON CONFLICT (crunch_models_address, model_address, cruncher_index)
      DO UPDATE SET desired_state = EXCLUDED.desired_state, ...
    `, [
      address,              // Parent CrunchModels account address
      data.crunch_id,       // Crunch this models list belongs to
      activeModel.model_key,
      activeModel.cruncher_index,
      activeModel.desired_state,
      blocktime
    ]);
  }
}
```

## Summary

### Data Source to Table Mapping

| Data Source (On-Chain) | Has Address? | Table | Storage Strategy |
|---|---|---|---|
| **Coordinator account** | ✅ Yes | `coordinator` | Direct indexing |
| **Cruncher account** | ✅ Yes | `cruncher` | Direct indexing |
| **Crunch account** | ✅ Yes | `crunch` | Direct indexing |
| **Model account** | ✅ Yes | `model` | Direct indexing |
| **Checkpoint account** | ✅ Yes | `checkpoint` | Direct indexing |
| **Checkpoint.prizes[]** | ❌ No | `checkpoint_prize` | Extract array from Checkpoint account |
| **CrunchModels account** | ✅ Yes | *(not stored)* | Extract `models[]` array only |
| **CrunchModels.models[]** | ❌ No | `crunch_models` | Extract array from CrunchModels account |
| **CheckpointClaimRecord** | ✅ Yes | `cruncher_crunch` | **Backfill:** Derive PDA from cruncher+crunch, fetch and decode<br>**Real-time:** Parse `register_cruncher` transactions |
| **register_cruncher tx** | ❌ No | `cruncher_crunch` | Real-time updates only |
| **CrunchRegistrationState** | ✅ Yes | *(skip)* | Operational counter only |

### Key Design Principles

1. **Tables WITH address column** = Solana accounts with their own on-chain address
2. **Tables WITHOUT address column** = Nested data (arrays) or derived data (transactions)
3. **Use ID-based foreign keys**, not address-based (e.g., `checkpoint_id` → `checkpoint.id`)
4. **Extract nested arrays** when indexing parent accounts (Checkpoint.prizes, CrunchModels.models)
5. **Parse transactions** to build junction tables (cruncher_crunch from register_cruncher events)

---

**Next Steps:**
1. Update database schema for `checkpoint_prize` and `crunch_models` (remove address columns, use ID-based FKs)
2. Update entity files to match corrected schema
3. Implement array extraction in storage service
4. Build cruncher→index mapping from registration transactions
5. Update all address-based foreign keys to use UUIDs instead
