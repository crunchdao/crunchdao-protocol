# Solana Account to PostgreSQL Database Migration Design

## Overview

This document describes the mapping between Solana program accounts (on-chain data structures) and PostgreSQL database tables for the CrunchDAO Coordinator Protocol indexer.

**Program ID:** `CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN`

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
- **Table:** `checkpoint_prize`
- **Parent Account:** `Checkpoint` (has address)
- **Relationship:** One Checkpoint → Many CheckpointPrizes
- **Key Strategy:**
  - Use composite key: `(checkpoint_address, cruncher_index)`
  - **NO** separate Solana address (it's part of Checkpoint account data)
  - Need to **extract** prizes array from decoded Checkpoint account

**Migration Strategy:**
```typescript
// When indexing a Checkpoint account:
const checkpoint = decode(checkpointAccount);
checkpoint.prizes.forEach(prize => {
  db.checkpoint_prize.upsert({
    checkpoint_address: checkpointAccount.address,
    cruncher_index: prize.cruncher_index,
    prize: prize.prize,
    claimed: prize.claimed,
  });
});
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
- **Table:** `crunch_models`
- **Parent Account:** `CrunchModels` (has address)
- **Relationship:** Tracks which models are active in which crunch
- **Key Strategy:**
  - Use composite key: `(crunch_models_address, model_address, cruncher_index)`
  - Parent account HAS address (the CrunchModels account itself)
  - Array elements extracted from `models` field

**Migration Strategy:**
```typescript
// When indexing a CrunchModels account:
const crunchModels = decode(crunchModelsAccount);
crunchModels.models.forEach(activeModel => {
  db.crunch_models.upsert({
    crunch_models_address: crunchModelsAccount.address, // Parent account address
    crunch_address: crunchModels.crunch_id,
    model_address: activeModel.model_key,
    cruncher_index: activeModel.cruncher_index,
    desired_state: activeModel.desired_state, // START or STOP
  });
});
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
pub struct CheckpointClaimRecord {
    pub cruncher_index: u16,
    pub crunch: Pubkey,
    pub checkpoint_index: u16,  // Pointer to last claimed checkpoint
    pub bump: u8,
}
```

**Purpose:** Tracks which checkpoint a cruncher has claimed up to (cursor/pointer)
**Indexed:** ❌ No - operational state
**Reason:** This is a pointer/cursor for on-chain claim logic, not prize distribution history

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

**Source:** Derived from `CrunchRegistrationState.next_index` + registration events

**Database Purpose:** Track which crunchers are registered for which crunches

**Schema:**
```sql
CREATE TABLE cruncher_crunch (
  id UUID PRIMARY KEY,
  cruncher_address VARCHAR(44) REFERENCES cruncher(address),
  crunch_address VARCHAR(44) REFERENCES crunch(address),
  cruncher_index INTEGER NOT NULL,  -- Index within this crunch
  registered_at TIMESTAMP,
  UNIQUE(crunch_address, cruncher_index)
);
```

**Migration Strategy:**
Since there's no single account type that directly stores this relationship, we need to derive it:

**Option A: From CheckpointPrize**
```typescript
// Infer cruncher participation from checkpoint prizes
const checkpointPrizes = await fetchAllCheckpointPrizes();
checkpointPrizes.forEach(prize => {
  // Prize has cruncher_index but NOT cruncher address
  // We need to maintain a separate mapping:
  // crunch_address + cruncher_index → cruncher_address
  db.cruncher_crunch.upsert({
    crunch_address: prize.checkpoint.crunch_address,
    cruncher_index: prize.cruncher_index,
    cruncher_address: lookupCruncherByIndex(crunch, prize.cruncher_index),
  });
});
```

**Option B: From transaction logs**
- Parse `register_cruncher` instruction calls
- Extract cruncher address + assigned index
- Build cruncher_crunch mapping

**Challenge:** On-chain data uses **indexes** (u16) but database needs **addresses** (Pubkey)

**Solution:** Maintain address→index mapping:
```typescript
// CrunchRegistrationState tells us the NEXT index, not historical assignments
// We need to either:
// 1. Parse all registration transactions chronologically
// 2. Store index assignments when we see them in CheckpointPrize
// 3. Use a separate index mapping account (if it exists)
```

## Database Schema Corrections Needed

### Current Issues

1. **checkpoint_prize table:**
   - ✅ Correctly has NO address column (it's not a separate account)
   - ❌ Currently uses `cruncher_address` but should use `cruncher_index`
   - ❌ Needs composite key: `(checkpoint_address, cruncher_index)`

2. **crunch_models table:**
   - ✅ Needs to track the parent `CrunchModels` account address
   - ❌ May be missing parent account address column
   - ❌ Needs composite key: `(crunch_models_address, model_address, cruncher_index)`

3. **cruncher_crunch table:**
   - ❌ No direct account source - needs derived migration
   - ✅ Correctly models many-to-many relationship
   - ⚠️ Requires index→address mapping logic

### Proposed Schema Updates

#### checkpoint_prize
```sql
CREATE TABLE checkpoint_prize (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  checkpoint_address VARCHAR(44) NOT NULL REFERENCES checkpoint(address) ON DELETE CASCADE,
  cruncher_index INTEGER NOT NULL,  -- Changed from cruncher_address!
  prize BIGINT NOT NULL,
  claimed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(checkpoint_address, cruncher_index)  -- Composite key
);

-- Index for lookups
CREATE INDEX idx_checkpoint_prize_checkpoint ON checkpoint_prize(checkpoint_address);
```

#### crunch_models
```sql
CREATE TABLE crunch_models (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  crunch_models_address VARCHAR(44) NOT NULL,  -- Parent CrunchModels account address
  crunch_address VARCHAR(44) NOT NULL REFERENCES crunch(address) ON DELETE CASCADE,
  model_address VARCHAR(44) NOT NULL REFERENCES model(address) ON DELETE CASCADE,
  cruncher_index INTEGER NOT NULL,
  desired_state desired_state NOT NULL,  -- START/STOP enum
  blocktime BIGINT,  -- For concurrent update protection
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(crunch_models_address, model_address, cruncher_index)
);

CREATE INDEX idx_crunch_models_crunch ON crunch_models(crunch_address);
CREATE INDEX idx_crunch_models_model ON crunch_models(model_address);
```

#### cruncher_crunch (requires index mapping)
```sql
CREATE TABLE cruncher_crunch (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  cruncher_address VARCHAR(44) NOT NULL REFERENCES cruncher(address) ON DELETE CASCADE,
  crunch_address VARCHAR(44) NOT NULL REFERENCES crunch(address) ON DELETE CASCADE,
  cruncher_index INTEGER NOT NULL,  -- Index within this specific crunch
  registered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(crunch_address, cruncher_address),
  UNIQUE(crunch_address, cruncher_index)
);

CREATE INDEX idx_cruncher_crunch_cruncher ON cruncher_crunch(cruncher_address);
CREATE INDEX idx_cruncher_crunch_crunch ON cruncher_crunch(crunch_address);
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
  - [ ] Parse `register_cruncher` transactions OR
  - [ ] Build from CheckpointClaimRecord observations
  - [ ] Populate `cruncher_crunch` junction table with index→address mapping

- [ ] **Skip these account types:**
  - [x] CrunchRegistrationState (counter only)
  - [x] CheckpointClaimRecord (claim pointer only)
  - [x] CoordinatorConfig (config only)
  - [x] CrunchModelsConfig (config only)
  - [x] SmpHotkey (unknown purpose)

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

| Account Type | Storage Strategy | Key Fields |
|---|---|---|
| **Checkpoint** | Direct indexing + extract prizes array | `address`, `prizes[]` |
| **CheckpointPrize** | Nested in Checkpoint | `(checkpoint_address, cruncher_index)` |
| **CrunchModels** | Direct indexing + extract models array | `address`, `models[]` |
| **ActiveModel** | Nested in CrunchModels | `(crunch_models_address, model_address, cruncher_index)` |
| **cruncher_crunch** | Derived from transactions | Parse `register_cruncher` calls |
| **CrunchRegistrationState** | ❌ Skip | Operational counter only |
| **CheckpointClaimRecord** | ❌ Skip | Claim cursor only |

---

**Next Steps:**
1. Update database schema for `checkpoint_prize` and `crunch_models`
2. Implement array extraction in storage service
3. Build cruncher→index mapping from registration transactions
4. Update entity files to match new schema
