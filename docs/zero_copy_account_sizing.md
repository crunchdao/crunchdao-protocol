# Zero Copy Account Sizing Analysis

This document analyzes account size constraints and zero copy implementation strategy for the CrunchDAO staking program.

## Account Size Analysis

### Current Account Limits

#### StakingPositions Account
**Location**: `programs/staking/src/state/staking_position.rs:5`

```rust
#[account]
#[derive(InitSpace)]
pub struct StakingPositions {
    pub stake_account_key: Pubkey,
    #[max_len(10)]
    pub positions: Vec<StakingPosition>,
    pub total_crnch_staked: u64,
    pub bump: u8,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone)]
pub struct StakingPosition {
    pub staking_pool_key: Pubkey,
    pub crnch_staked: u64,
    pub shares_aquired: u64,
}
```

**Size Breakdown:**
- Account discriminator: 8 bytes
- `stake_account_key` (Pubkey): 32 bytes
- `positions` Vec prefix: 4 bytes
- Each `StakingPosition`: 32 + 8 + 8 = **48 bytes**
- `total_crnch_staked` (u64): 8 bytes
- `bump` (u8): 1 byte

**Current size with max_len(10)**: 8 + 32 + 4 + (10 × 48) + 8 + 1 = **533 bytes**

**Maximum theoretical positions** (10 MB Solana limit): ~208,000 positions
**Practical limit with 10 KB transaction size**: ~200 positions

#### StakingPool Account
**Location**: `programs/staking/src/state/staking_pool.rs:8`

```rust
#[account]
#[derive(InitSpace)]
pub struct StakingPool {
    pub coordinator: Pubkey,
    pub coordinator_staking_account: Pubkey,
    pub total_staked: u64,
    pub total_self_staked: u64,
    pub total_shares: u64,
    pub total_self_shares: u64,
    #[max_len(10)]
    pub positions: Vec<StakingPoolShares>,
    #[max_len(52)]
    pub payout_events: Vec<StakingPoolPayoutEvent>,
    pub bump: u8,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone)]
pub struct StakingPoolPayoutEvent {
    pub crunch: Pubkey,
    pub checkpoint_index: u8,
    pub total_crnch_distributed: u64,
    pub total_crnch_staked: u64,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone)]
pub struct StakingPoolShares {
    pub staking_account_key: Pubkey,
    pub shares: u64,
    pub crnch_staked: u64,
}
```

**Size per item:**
- `StakingPoolShares`: 32 + 8 + 8 = **48 bytes**
- `StakingPoolPayoutEvent`: 32 + 1 + 8 + 8 = **49 bytes**

**Base account overhead:**
- Discriminator: 8 bytes
- coordinator: 32 bytes
- coordinator_staking_account: 32 bytes
- total_staked: 8 bytes
- total_self_staked: 8 bytes
- total_shares: 8 bytes
- total_self_shares: 8 bytes
- positions Vec prefix: 4 bytes
- payout_events Vec prefix: 4 bytes
- bump: 1 byte
- **Total base: 113 bytes**

**Current size**: 113 + (10 × 48) + (52 × 49) = **3,141 bytes**

### Recommended Maximum Sizes

**StakingPool size scenarios** (staying under 10 KB):

| positions | payout_events | Total Size | Rent (approx) |
|-----------|---------------|------------|---------------|
| 10        | 52            | 3,141 B    | ~0.023 SOL    |
| 50        | 100           | 7,413 B    | ~0.053 SOL    |
| 100       | 100           | 9,813 B    | ~0.070 SOL    |
| 50        | 150           | 9,863 B    | ~0.070 SOL    |
| 200       | 0             | 9,713 B    | ~0.069 SOL    |

**Recommended balance**: positions=100, payout_events=100 (9,813 bytes total)

**For payout_events**:
- Current 52 = ~1 year of weekly rewards
- 100-150 = 2-3 years of history

## Box<Account<>> Benefits

**Location**: `programs/staking/src/instructions/stake.rs:27`

```rust
pub staking_positions: Box<Account<'info, StakingPositions>>,
pub staking_pool: Box<Account<'info, StakingPool>>,
```

### Why Box Helps

**Stack vs Heap allocation:**
- Without `Box`: Entire account data allocated on **stack** (4 KB limit per frame)
- With `Box`: Only pointer on stack (8 bytes), account data on **heap**

**Critical for large accounts:**
- 100 positions in StakingPool = ~4.8 KB (exceeds stack frame)
- Boxing prevents stack overflow errors
- No runtime overhead beyond single pointer indirection

**Essential when scaling beyond 100 positions**

## Zero Copy Implementation Strategy

Based on analysis of Pyth governance system (`docs/zero_copy_investigate.claude.md`), we recommend implementing zero copy for both accounts.

### Recommended Approach: Split StakingPool

**Problem with current design:**
- Single StakingPool account combines pool state, positions, and payout history
- Pre-allocating for max positions wastes space for small pools
- Not capital efficient

**Proposed solution**: Separate positions into dedicated account

#### 1. StakingPool (Core Pool State)
**Similar to Pyth's PoolData** - Fixed size with circular buffer

```rust
#[account(zero_copy)]
#[repr(C)]
pub struct StakingPool {
    pub coordinator: Pubkey,
    pub coordinator_staking_account: Pubkey,
    pub total_staked: u64,
    pub total_self_staked: u64,
    pub total_shares: u64,
    pub total_self_shares: u64,
    pub payout_events: [StakingPoolPayoutEvent; 150],  // Circular buffer
    pub num_payout_events: u64,
    pub next_payout_index: u64,  // For circular buffer
    pub bump: u8,
}
```

**Size**: ~7.5 KB (fixed)
**Pattern**: Fixed allocation with data turnover (like Pyth PoolData)

#### 2. StakingPoolPositions (Dynamic Positions)
**Similar to Pyth's PositionData** - Dynamic growth

```rust
#[account(zero_copy)]
#[repr(C)]
pub struct StakingPoolPositions {
    pub staking_pool: Pubkey,
    pub owner: Pubkey,  // For validation
    // Dynamic array follows: 40 + n * 48 bytes
}
```

**Size**: 40 + (n × 48) bytes where n = number of positions
**Pattern**: User-driven dynamic growth (like Pyth PositionData)

**Growth scenarios:**
- Small pool: 10 positions = 520 bytes
- Medium pool: 50 positions = 2,440 bytes
- Large pool: 100 positions = 4,840 bytes
- Very large pool: 200 positions = 9,640 bytes

#### 3. StakingPositions (User Positions)
**Keep existing structure** - already follows Pyth pattern

Current implementation is fine for user-specific positions. Could convert to zero_copy if scaling beyond 50 positions per user.

### PDA Derivation

```rust
// StakingPool (one per coordinator)
seeds = [
    STAKING_POOL_SEED,
    coordinator.key().as_ref()
]

// StakingPoolPositions (one per pool)
seeds = [
    STAKING_POOL_POSITIONS_SEED,
    staking_pool.key().as_ref()
]

// StakingPositions (one per user)
seeds = [
    STAKING_POSITIONS_SEED,
    staker.key().as_ref()
]
```

### Implementation Pattern

```rust
impl StakingPoolPositions {
    pub const BASE_SIZE: usize = 40;
    pub const POSITION_SIZE: usize = 48;

    pub fn size_for_positions(num_positions: usize) -> usize {
        Self::BASE_SIZE + (num_positions * Self::POSITION_SIZE)
    }

    pub fn get_position(&self, index: usize) -> Option<&StakingPoolShares> {
        // Direct memory access to position at index
        // No deserialization overhead
    }

    pub fn add_position(&mut self, position: StakingPoolShares) -> Result<()> {
        // Requires account realloc in instruction
        // Adjust rent accordingly
    }
}
```

### Circular Buffer Pattern for Payout Events

Following Pyth's events array pattern:

```rust
impl StakingPool {
    pub const MAX_PAYOUT_EVENTS: usize = 150;

    pub fn add_payout_event(&mut self, event: StakingPoolPayoutEvent) {
        let index = self.next_payout_index as usize % Self::MAX_PAYOUT_EVENTS;
        self.payout_events[index] = event;
        self.next_payout_index += 1;
        if self.num_payout_events < Self::MAX_PAYOUT_EVENTS as u64 {
            self.num_payout_events += 1;
        }
    }

    pub fn get_payout_event(&self, index: usize) -> &StakingPoolPayoutEvent {
        &self.payout_events[index % Self::MAX_PAYOUT_EVENTS]
    }
}
```

## Benefits of Proposed Architecture

### 1. Cost Efficiency
- **Pay only for what you use**: Small pools don't pay for unused position slots
- **Predictable payout history costs**: Fixed circular buffer size
- **Dynamic scaling**: Positions account grows/shrinks with usage

### 2. Performance
- **Zero copy access**: No deserialization overhead for large arrays
- **Direct memory access**: Fast position lookups without copying
- **Reduced stack usage**: Large accounts on heap, not stack

### 3. Scalability
- **Supports 100+ positions** per pool without pre-allocation
- **150 weeks of payout history** (3 years at weekly rewards)
- **No transaction size issues**: Each account stays reasonable

### 4. Proven Pattern
- **Pyth uses identical approach**: PoolData + PositionData separation
- **Battle-tested in production**: Handles thousands of users
- **Best practices**: Follows Anchor zero_copy patterns

## Migration Considerations

### Breaking Changes
- Existing StakingPool accounts need migration
- New account structure requires program upgrade
- PDA seeds remain compatible

### Migration Strategy
1. Deploy new program version with both account types
2. Create migration instruction to split existing pools
3. Use versioned accounts during transition
4. Deprecate old account type after migration window

### Backward Compatibility
- Keep old account type as deprecated
- New instructions only work with new accounts
- Migration instruction handles conversion

## Comparison with Pyth Governance

| Aspect | Pyth PoolData | Our StakingPool | Similarity |
|--------|---------------|-----------------|------------|
| Size | 2 MB (fixed) | ~7.5 KB (fixed) | ✅ Fixed allocation |
| Events | 52 (circular) | 150 (circular) | ✅ Same pattern |
| Pattern | Core pool state | Core pool state | ✅ Identical purpose |

| Aspect | Pyth PositionData | Our StakingPoolPositions | Similarity |
|--------|-------------------|--------------------------|------------|
| Size | 40 + n×200 | 40 + n×48 | ✅ Dynamic growth |
| Growth | User-driven | Pool-driven | ✅ Similar pattern |
| Pattern | Per-user positions | Per-pool positions | ✅ Same concept |

## Recommendations

### Immediate (Current Architecture)
1. ✅ Keep `Box<Account<>>` wrappers on both accounts
2. ✅ Increase StakingPool limits to: positions=100, payout_events=100
3. ✅ Update tests for larger account sizes

### Future (Zero Copy Migration)
1. 🎯 **High Priority**: Split StakingPool into StakingPool + StakingPoolPositions
2. 🎯 **High Priority**: Implement zero_copy for both split accounts
3. 📋 Medium Priority: Convert StakingPositions to zero_copy if scaling beyond 50

### Timeline
- **Phase 1**: Increase current limits, keep Box wrappers (immediate)
- **Phase 2**: Design and test zero_copy split architecture (1-2 weeks)
- **Phase 3**: Migration strategy and deployment (2-4 weeks)

## References

- Pyth governance zero copy investigation: `docs/zero_copy_investigate.claude.md`
- Anchor zero_copy docs: https://www.anchor-lang.com/docs/space#zero-copy
- Solana account size limits: https://solana.com/docs/core/accounts#size
