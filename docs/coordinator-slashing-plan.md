# Coordinator Slashing Plan

## Objectives
- **Follow Pyth's battle-tested implementation as closely as possible** - Their governance staking slashing mechanism is proven in production with real economic value. We adopt their patterns, architecture, and security model with minimal deviation.
- Allow governance or an authorized watchdog to penalize coordinators that misbehave (e.g., model submission fraud, reward withholding) by slashing part of their staked CRNCH plus the stake delegated to them.
- Ensure slashes propagate deterministically to delegators so rewards and stake balances remain consistent with on-chain history.
- Provide transparent audit trail through permanent on-chain SlashEvent accounts (following Pyth's approach: minimal on-chain data - only epoch, slash_ratio, and slash_custody).

## Reference Implementation
This plan is aligned with the Pyth Governance Staking slashing mechanism (https://github.com/pyth-network/governance/tree/main/staking), which has been battle-tested in production. We adopt their core architectural patterns while adapting to our coordinator pool context.

**Key Pyth Patterns We're Adopting:**
1. Separate `SlashEvent` PDA accounts (not ring buffer)
2. Two-phase process: authority creates event → permissionless execution
3. Strict epoch-bounded slashing (same epoch only)
4. Position-based slashing via CPI to staking program
5. Sequential event processing enforced by `next_slash_event_index`
6. Previous epoch state validation to prevent gaming

## Existing Building Blocks
- ✅ `programs/coordinator-pool/src/state/delegation_record.rs` already tracks `next_slash_event_index` (identical to Pyth's structure!)
- ✅ DelegationRecord helper methods `assert_up_to_date()` and `advance()` already implemented
- `programs/coordinator-pool/src/state/config.rs` stores `reward_program_authority` (will gate slash event creation)
- Need to add: `slash_custody` account to config for receiving slashed funds
- Reward events are already recorded per epoch in `programs/coordinator-pool/src/state/event.rs`
- Admin CLI includes a placeholder `slash-pool` command, so the UX entry point exists but lacks implementation.

## Proposed Slashing Flow (Following Pyth's Two-Phase Architecture)

### Phase 1: Create Slash Event (Authority-Gated)
**Instruction:** `create_slash_event(index: u64, slash_ratio: frac64)`

**Authority:** `reward_program_authority` from CoordinatorPoolConfig

**Process:**
1. Validate the caller is the `reward_program_authority`
2. Validate `index` matches the coordinator's current `num_slash_events` counter
3. Create a new `SlashEvent` PDA account with seeds: `[b"slash-event", coordinator.key(), index.to_be_bytes()]`
4. Store in SlashEvent:
   - `epoch`: Current epoch (via `get_current_epoch()`)
   - `slash_ratio`: Percentage to slash (0-1,000,000 representing 0-100% with 6 decimals)
   - `slash_custody`: Token account to receive slashed funds
   - `coordinator`: The coordinator being slashed
5. Increment `CoordinatorPoolData.num_slash_events[coordinator_index]`

**Key Difference from Pyth:** We slash coordinators (not publishers), but the pattern is identical.

### Phase 2: Execute Slash (Permissionless)
**Instruction:** `slash(index: u64)`

**Authority:** Anyone (permissionless after event creation)

**Process:**
1. **Validation:**
   - Load `SlashEvent` PDA for the given index
   - Assert `delegation_record.assert_up_to_date(current_epoch)` (delegator must be current)
   - Require `index >= delegation_record.next_slash_event_index` (prevent replay)
   - Require `current_epoch >= slash_event.epoch`

2. **Epoch Window Check:**
   - If `current_epoch > slash_event.epoch`: slash window has passed, increment `next_slash_event_index` and return (no-op)
   - Else: proceed with slashing (only slashes in the same epoch as event creation)

3. **Sequential Processing:**
   - Require `delegation_record.next_slash_event_index == index` (strict ordering)
   - Increment `delegation_record.next_slash_event_index`

4. **CPI to Staking Program:**
   ```rust
   let slashed_amount = staking::cpi::slash_account(
       CpiContext::new(...),
       slash_event.slash_ratio,
   )?.get();
   ```
   - Staking program iterates through all positions
   - Slashes positions matching the coordinator that currently exist
   - Returns total amount slashed

5. **Pool Accounting Update:**
   ```rust
   pool_data.apply_slash(
       &coordinator.key(),
       &stake_account.key(),  // Identifies which stake account was slashed
       slashed_amount,
       current_epoch,
   )?;
   ```
   - Uses `stake_account_key` to determine if self-stake vs other-stake by comparing to coordinator's derived stake account
   - Derives coordinator's stake account for comparison (1-to-1 relationship)
   - Reduces `del_state.total_delegation` by slashed amount **immediately in current epoch**
   - **Note:** Does NOT modify `delta_delegation` - only affects active stake, not pending delegation changes

6. **Token Transfer:**
   - Transfer slashed tokens from stake account custody to `slash_custody` via SPL Token CPI

**Timing Semantics:**

Slashing has different timing than normal delegation changes:

| Operation | Modifies | Effect Timing | Rationale |
|-----------|----------|---------------|-----------|
| `add_delegation()` | `delta_delegation` | Next epoch (deferred) | Warmup period for new stake |
| `remove_delegation()` | `delta_delegation` | Next epoch (deferred) | Cooldown period for withdrawals |
| `apply_slash()` | `total_delegation` | **Current epoch (immediate)** | Punitive action must stop rewards ASAP |

**Example:**
- Epoch 100 start: `total_delegation = 1000`, `delta_delegation = 0`
- During epoch 100: `add_delegation(500)` → `delta_delegation = +500`
- During epoch 100: `apply_slash(300)` → `total_delegation = 700`
- Epoch 100 rewards: Calculated using `total_delegation = 700` (slash already applied)
- Epoch 100 end: `advance_delta_delegation()` → `total_delegation = 700 + 500 = 1200`, `delta_delegation = 0`

This means pending delegations are NOT affected by slashes - only active stake at the time of slashing is penalized.

**Key Differences from Pyth:**
1. We need to handle both self-delegation and other-delegation separately in `apply_slash()`
2. **No position locking** - see limitation below

### ⚠️ **Known Limitation: No Slash Escape Prevention**

**Decision:** We allow instant unstaking without cooldown periods or debt tracking.

**Consequence:** Delegators can escape slashing by closing positions before slash execution:

**Example Attack:**
1. Epoch 100: Coordinator commits fraud
2. Epoch 100 (minutes later): Alice sees rumors, immediately closes position and withdraws
3. Epoch 100 (later): Authority creates SlashEvent
4. Epoch 100: Slash execution runs - Alice's position no longer exists, she escapes slash

**Options Considered:**

| Option | Description | Trade-offs |
|--------|-------------|------------|
| **1. Cooldown Period (Pyth approach)** | Require N epochs wait before unstaking | ✅ Prevents escape<br>❌ Poor UX (forced lock)<br>❌ Complex state machine |
| **2. Debt Tracking** | Track unpaid slash debt, collect on next stake | ✅ Prevents escape<br>✅ No forced lock<br>❌ Diverges from Pyth<br>❌ Additional account storage |
| **3. Accept Limitation (CHOSEN)** | Allow instant unstaking, accept escape risk | ✅ Simple implementation<br>✅ Better UX<br>❌ Sophisticated delegators can escape slashing |

**Rationale for Option 3:**
- Simpler initial implementation following Pyth patterns
- Instant unstaking provides better user experience
- Slashing primarily targets coordinator self-stake (harder to escape)
- Community delegators less likely to monitor closely enough to escape
- Can add option 1 or 2 in future if abuse becomes prevalent

**Mitigation:**
- Fast slash execution (within same epoch as misbehavior detection)
- Public disclosure of slashing events deters abuse
- Repeated escape attempts visible on-chain, harms reputation

### Position Slashing Logic (Staking Program)
**Function:** `slash_positions(current_epoch, coordinator, slash_ratio, ...)`

**Algorithm:**
1. Validate `slash_ratio <= 1,000,000` (100%)
2. Iterate through all positions in the stake account
3. For each position matching `TargetWithParameters::CoordinatorPool { coordinator }`:
   - Calculate: `to_slash = (position.amount * slash_ratio) / 1,000,000`
   - Reduce position amount or delete if fully slashed
   - Accumulate total slashed amount
4. Return total slashed amount

**Key Differences from Pyth:**
1. **No previous epoch state check** - we slash all current positions regardless of when they were created
2. **Simpler return value** - just total amount, not broken down by state categories
3. **No account solvency check** - Pyth has fallback logic to slash governance positions if needed; unclear when this triggers, not implementing initially

### Fund Distribution
**Pyth Approach:** All slashed funds → single `slash_custody` account

**Our Context:** We have burn + foundation wallet split. Two options:
1. **Option A (Simpler, aligned with Pyth):** All slashed funds → single `slash_custody` account, governance decides distribution later
2. **Option B (More complex):** Split during slashing using existing burn/foundation margin percentages

**Recommendation:** Start with Option A for simplicity and alignment with Pyth's proven pattern.

## Implementation Phases (Aligned with Pyth's Architecture)

### Phase 1 – Core Data Structures & State (≈4 files)

**1.1 SlashEvent Account** (`programs/coordinator-pool/src/state/slash.rs` - NEW)
```rust
#[account]
pub struct SlashEvent {
    pub epoch: u64,           // Epoch when event was created
    pub slash_ratio: frac64,  // 0-1,000,000 (0-100% with 6 decimals)
    pub slash_custody: Pubkey, // Token account receiving slashed funds
}
// PDA seeds: [b"slash-event", coordinator.key(), index.to_be_bytes()]
// Note: coordinator derived from PDA seeds (like Pyth), not stored in struct
```

**1.2 Update CoordinatorPoolConfig** (`programs/coordinator-pool/src/state/config.rs`)
- Add `slash_custody: Pubkey` field (token account for receiving slashed funds)

**1.3 Update CoordinatorPoolData** (`programs/coordinator-pool/src/state/coordinator_pool.rs`)
- Add `num_slash_events: [u64; MAX_COORDINATORS]` array to track slash event count per coordinator
- Add `apply_slash()` method:
  ```rust
  pub fn apply_slash(
      &mut self,
      coordinator: &Pubkey,
      slashed_amount: u64,
      current_epoch: u64,
  ) -> Result<()>
  ```
  - Derives stake account positions address (1-to-1 with coordinator)
  - Updates appropriate delegation state (self vs other)

**1.4 DelegationRecord** (`programs/coordinator-pool/src/state/delegation_record.rs`)
- ✅ Already has `next_slash_event_index` and helper methods!
- No changes needed (perfect alignment with Pyth)

### Phase 2 – Coordinator Pool Instructions (≈3 files)

**2.1 Create Slash Event Instruction** (`programs/coordinator-pool/src/instructions/admin/create_slash_event.rs` - NEW)
```rust
pub fn create_slash_event(
    ctx: Context<CreateSlashEvent>,
    index: u64,
    slash_ratio: frac64,
) -> Result<()>
```
- Authority: `reward_program_authority`
- Creates SlashEvent PDA
- Validates index sequencing
- Increments `num_slash_events` counter

**2.2 Slash Execution Instruction** (`programs/coordinator-pool/src/instructions/slash.rs` - NEW)
```rust
pub fn slash(
    ctx: Context<Slash>,
    index: u64,
) -> Result<()>
```
- Permissionless (anyone can execute after event created)
- Validates delegation record is up-to-date
- Checks epoch window (only slashes in same epoch)
- CPIs to staking program's `slash_account`
- Updates pool accounting via `apply_slash()`

**2.3 Context Definitions** (`programs/coordinator-pool/src/context.rs`)
- Add `CreateSlashEvent` context (10+ accounts)
- Add `Slash` context (15+ accounts including CPI accounts)

### Phase 3 – Staking Program Slashing Logic (≈3 files)

**3.1 Add `slash_account` Instruction** (`programs/staking/src/lib.rs`)
```rust
pub fn slash_account(
    ctx: Context<SlashAccount>,
    slash_ratio: u64,
) -> Result<u64>  // Returns total_slashed
```
- Authority: `pool_authority` (coordinator pool config PDA)
- Calls `slash_positions()` on position array
- Transfers slashed tokens to slash_custody
- Returns total amount slashed

**3.2 Add `slash_positions()` Method** (`programs/staking/src/state/staking_positions_dynamic.rs`)
```rust
pub fn slash_positions(
    &mut self,
    current_epoch: u64,
    coordinator: &Pubkey,
    slash_ratio: u64,
) -> Result<u64>
```
- Iterates all positions in the account
- For each position matching the coordinator:
  - Calculates slash amount: `(amount * slash_ratio) / 1,000,000`
  - Reduces position amount or deletes if fully slashed
- Returns total amount slashed across all positions

**3.3 Context Definition** (`programs/staking/src/context.rs`)
- Add `SlashAccount` context with custody accounts and token program

**Simplifications vs Pyth:**
- No previous epoch state checks (allows escape via instant unstaking - see limitation above)
- No complex state categorization (WARMUP/ACTIVE sufficient)
- Simpler return value (just total, not broken down by state)

### Phase 4 – Error Handling (≈2 files)

**4.1 New Errors** (`programs/coordinator-pool/src/errors.rs`)
- `InvalidSlashRatio` - Slash ratio > 100%
- `WrongSlashEventOrder` - Events not processed sequentially
- `InvalidSlashEventIndex` - Event index mismatch
- `InvalidSlashCustodyAccount` - Wrong custody destination
- `OutdatedDelegatorAccounting` - ✅ Already exists!

**4.2 Staking Program Errors** (`programs/staking/src/errors.rs`)
- `InvalidSlashRatio` - Slash ratio > 1,000,000

### Phase 5 – Integration Tests (≈2 files)

**5.1 Coordinator Pool Tests** (`tests/coordinator-pool-slash.spec.ts` - NEW)
- Test slash event creation
- Test epoch windowing (same epoch vs expired)
- Test sequential processing enforcement
- Test permissionless execution
- Test multiple delegators

**5.2 End-to-End Tests** (`tests/slash-e2e.spec.ts` - NEW)
- Full flow: create event → execute slash → verify balances
- Test partial slashing (50%, 25%, etc.)
- Test full slashing (100%)
- Test multiple positions per delegator

**5.3 Rust Unit Tests** (`programs/staking/src/state/staking_positions_dynamic.rs`)
- Property-based testing for `slash_positions()` (similar to Pyth's QuickCheck tests)
- Edge cases: empty accounts, zero slash ratio, 100% slash

### Phase 6 – SDK & CLI Tooling (≈4 files)

**6.1 SDK Service Methods** (`packages/sdk/lib/services/CoordinatorPoolService.ts`)
```typescript
async createSlashEvent(
  coordinator: PublicKey,
  index: number,
  slashRatio: number,  // 0-100
  slashCustody: PublicKey
): Promise<TransactionSignature>

async executeSlash(
  coordinator: PublicKey,
  delegator: PublicKey,
  index: number
): Promise<TransactionSignature>

async getSlashEvents(
  coordinator: PublicKey
): Promise<SlashEvent[]>
```

**6.2 Admin CLI Commands** (`packages/admin-cli/src/commands/coordinator-pool/`)
```bash
# Create slash event (authority only)
crunch-admin coordinator-pool create-slash-event <coordinator> <index> <ratio>

# Execute slash for a delegator (permissionless)
crunch-admin coordinator-pool execute-slash <coordinator> <delegator> <index>

# List slash events for a coordinator
crunch-admin coordinator-pool list-slash-events <coordinator>
```

**Note:** No `--reason` flag - reasons/justification should be published off-chain (governance forums, proposals, etc.) like Pyth does.

**6.3 Helper Utilities** (`packages/sdk/lib/utils/slashing.ts` - NEW)
- `calculateSlashImpact()` - Preview slashing effects
- `fetchSlashHistory()` - Get all slash events for coordinator
- `needsSlashProcessing()` - Check if delegator has pending slashes

---

## Detailed Comparison: Our Implementation vs Pyth Governance Staking

This section provides a comprehensive analysis of how our coordinator slashing implementation aligns with and differs from Pyth's battle-tested governance staking slashing mechanism.

### 🟢 **Patterns We're Adopting (100% Alignment)**

| Pattern | Pyth Implementation | Our Implementation |
|---------|---------------------|-------------------|
| **Event Storage** | Separate `SlashEvent` PDA per event | ✅ Same - Separate PDA per event |
| **Sequential Processing** | `next_slash_event_index` in DelegationRecord | ✅ Same - Already implemented! |
| **Two-Phase Flow** | Create (authority) → Execute (permissionless) | ✅ Same - Identical pattern |
| **Epoch Windowing** | Only slash in same epoch as event | ✅ Same - Strict epoch bounds |
| **CPI Architecture** | Integrity Pool → Staking CPI | ✅ Same - Coordinator Pool → Staking CPI |
| **Slash Ratio Format** | frac64 (0-1,000,000 = 0-100%) | ✅ Same - 6 decimal precision |
| **Permissionless Execution** | Anyone can trigger after event created | ✅ Same - Reduces bottlenecks |
| **Index Validation** | Sequential index checking | ✅ Same - Prevents replay attacks |
| **Return Values** | (locked_slashed, preunlocking_slashed) | ✅ Same - Explicit accounting |

### 🟡 **Contextual Differences**

| Aspect | Pyth | Our Implementation |
|--------|------|-------------------|
| Entity | Publishers | Coordinators |
| Stake Account Mapping | Many-to-one (multiple stake accounts per publisher) | **One-to-one (coordinator → stake account)** |
| Stake Account Lookup | Stored in pool_data, passed as parameter | **Derived from coordinator pubkey** |
| Position States | UNLOCKED, LOCKING, LOCKED, PREUNLOCKING, UNLOCKING | WARMUP, ACTIVE |
| Delegation Tracking | Separate `self_del_state` and `del_state` | Same - separate tracking |
| Fund Destination | `slash_custody` | Same - single `slash_custody` |
| Governance Solvency Check | Has fallback to slash governance positions | Not implementing (unclear when needed) |

**Important:** In Pyth, a publisher can have multiple stake accounts, requiring pool_data to track the mapping. In CrunchDAO, each coordinator has exactly one predefined stake account position, allowing us to derive the address deterministically (similar to how we already derive coordinator accounts in `CoordinatorPoolData::derive_coordinator_accounts()`).

### Program Structure Comparison

| Component | Pyth | Ours |
|-----------|------|------|
| Pool Program | `integrity-pool` | `coordinator-pool` |
| Staking Program | `staking` | `staking` |
| Authority | `reward_program_authority` | `reward_program_authority` |
| Target Enum | `IntegrityPool { publisher }` | `CoordinatorPool { coordinator }` |

### 📊 **Feature Comparison Matrix**

| Feature | Pyth | Ours | Status |
|---------|------|------|--------|
| Separate SlashEvent accounts | ✅ | ✅ | Adopting |
| Two-phase create/execute | ✅ | ✅ | Adopting |
| Epoch-bounded slashing | ✅ | ✅ | Adopting |
| Permissionless execution | ✅ | ✅ | Adopting |
| Sequential event processing | ✅ | ✅ | Already implemented! |
| Previous epoch state check | ✅ | ❌ | **NOT implementing** (allows escape) |
| Position iteration & slashing | ✅ | ✅ | Adopting |
| Governance position fallback | ✅ | ❌ | Not needed (different model) |
| Position lock/cooldown | ✅ | ❌ | **NOT implementing** (instant unstake) |
| Self vs other delegation split | ✅ | ✅ | Adopting |
| Property-based testing | ✅ | ✅ | Adopting (QuickCheck) |
| CPI for slashing execution | ✅ | ✅ | Adopting |
| Delegation record validation | ✅ | ✅ | Already implemented! |

### 🎯 **Key Changes from Original Plan**

| Aspect | Original Plan | Pyth Pattern | Our Implementation |
|--------|--------------|--------------|-------------------|
| Event Storage | Ring buffer | Separate PDA per event | ✅ Separate PDA |
| Execution Authority | slash_custody only | Permissionless | ✅ Permissionless |
| Epoch Handling | Range-based | Same-epoch only | ✅ Same-epoch only |
| Slashing Location | Coordinator-pool | CPI to staking | ✅ CPI to staking |
| Escape Prevention | Not specified | Previous epoch check + lock | ❌ **None** |
| Fund Distribution | Burn + foundation | Single slash_custody | ✅ Single slash_custody |

**Major Simplification:** No escape prevention (cooldown or debt tracking) - allows instant unstaking even during slash events

### 🔬 **Technical Deep Dive: Key Algorithm Differences**

#### Slash Ratio Calculation (Identical)
```rust
// Both implementations
let to_slash = (position.amount * slash_ratio) / 1_000_000;
```

#### Position Slashing (Simplified)
```rust
// Pyth - with escape prevention
let prev_state = position.get_current_position(current_epoch - 1)?;
if prev_state == PositionState::LOCKED || prev_state == PositionState::PREUNLOCKING {
    let to_slash = (position.amount * slash_ratio) / 1_000_000;
    // Categorize by current state for different accounting
}

// Ours - no escape prevention
if position.target == coordinator {
    let to_slash = (position.amount * slash_ratio) / 1_000_000;
    position.amount -= to_slash;
    total_slashed += to_slash;
}
// Simpler: no state checks, no categorization
```

#### Pool Accounting Update
```rust
// Pyth - passed stake account, single delegation bucket
pub fn apply_slash(
    &mut self,
    publisher: &Pubkey,
    stake_account_positions_key: &Pubkey,  // Passed as parameter
    locked_slashed: u64,
    preunlocking_slashed: u64,
    current_epoch: u64,
) -> Result<()> {
    del_state.total_delegation -= locked_slashed + preunlocking_slashed;
}

// Ours - derive stake account, separate self/other buckets
pub fn apply_slash(
    &mut self,
    coordinator: &Pubkey,
    stake_account_key: &Pubkey,
    slashed_amount: u64,
    current_epoch: u64,
) -> Result<()> {
    self.assert_up_to_date(current_epoch)?;

    let coordinator_index = self.get_coordinator_index(coordinator)?;

    // Derive coordinator's stake account (1-to-1 relationship)
    let (coordinator_stake_account, _) = Self::derive_coordinator_accounts(coordinator);

    // Determine if self-stake or other-stake
    let del_state = if stake_account_key == &coordinator_stake_account {
        &mut self.self_del_state[coordinator_index]
    } else {
        &mut self.del_state[coordinator_index]
    };

    del_state.total_delegation -= slashed_amount;

    Ok(())
}
```

### 🛡️ **Security Properties**

**Implemented:**
1. **No Replay Attacks:** Sequential `next_slash_event_index` prevents double-slashing
2. **No Retroactive Slashing:** Epoch windowing limits time window
3. **No Unauthorized Slashing:** Authority-gated event creation
4. **Transparent Audit Trail:** Permanent SlashEvent accounts
5. **Deterministic Execution:** All delegators process same events in same order

**NOT Implemented (vs Pyth):**
6. **⚠️ Escape via unstaking:** No previous epoch state check - delegators can close positions before slash execution

### 📈 **Benefits of Pyth-Aligned Architecture**

1. **Battle-Tested:** Live on mainnet with real economic value
2. **Proven Scalability:** Handles multiple publishers and delegators
3. **Property-Based Testing:** Uses QuickCheck for edge case coverage
4. **Scalable Design:** Separate PDA accounts vs fixed-size ring buffers

### ⚠️ **Implementation Risks & Mitigations**

| Risk | Mitigation |
|------|-----------|
| Position state model mismatch | Start simple (WARMUP/ACTIVE), enhance if needed |
| CPI complexity | Follow Pyth's exact CPI pattern, comprehensive testing |
| Epoch synchronization issues | Use same epoch utility as Pyth (`get_current_epoch()`) |
| Account size with separate PDAs | SlashEvents are small (56 bytes), not a concern |
| Testing coverage gaps | Adopt Pyth's property-based testing approach |
| Migration from existing events | No migration needed - `next_slash_event_index` already exists! |

---

## Summary

**Implementation approach:** Follow Pyth's architecture with one major simplification:
- ✅ Two-phase flow (authority creates event, permissionless execution)
- ✅ Separate SlashEvent PDA accounts
- ✅ Epoch-bounded slashing (same epoch only)
- ✅ CPI from coordinator-pool to staking program
- ✅ Sequential processing via `next_slash_event_index`
- ❌ **NO escape prevention** (no cooldown, no debt tracking)

**Key differences:**
- Coordinators instead of publishers (naming only)
- One-to-one stake account mapping (vs many-to-one)
- **Instant unstaking allowed** - delegators can escape slashing by closing positions quickly
- Simpler position states (WARMUP/ACTIVE vs 5-state machine)

**Alignment:** ~75% (core event/execution patterns identical, but missing escape prevention)
