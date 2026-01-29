# PDA Derivation Audit

This document catalogs all PDA derivations found across integration tests and provides a centralized location for each program.

## Summary

### Coordinator Program (coordinator::ID)
| PDA Name | Seeds | Program | Helper Function | Locations |
|----------|-------|---------|----------------|-----------|
| Config | `[CONFIG_SEED]` | coordinator::ID | ✅ `coordinator_helpers::instructions::helpers::config_pda()` | 3 files |
| Coordinator | `[COORDINATOR_SEED, owner]` | coordinator::ID | ✅ `coordinator_helpers::instructions::helpers::coordinator_pda(owner)` | Multiple files |
| Crunch | `[CRUNCH_SEED, name]` | coordinator::ID | ✅ `coordinator_helpers::instructions::helpers::crunch_pda(name)` | Multiple files |
| Cruncher | `["cruncher", wallet]` | coordinator::ID | ❌ None | 2 test files |
| Reward Vault | `[CRUNCH_VAULT_SEED, crunch]` | coordinator::ID | ❌ None | crunch_instruction.rs |
| Reward Vault Authority | `[CRUNCH_AUTHORITY_SEED, crunch]` | coordinator::ID | ❌ None | crunch_instruction.rs |
| SMP Hotkey | `[SMP_HOTKEY, owner]` | coordinator::ID | ❌ None | register_coordinator_instruction.rs |

### Coordinator Pool Program (coordinator_pool::ID)
| PDA Name | Seeds | Program | Helper Function | Locations |
|----------|-------|---------|----------------|-----------|
| Pool Config | `[COORDINATOR_POOL_CONFIG]` | coordinator_pool::ID | ❌ None | ~20 files |
| Epoch Claim Record (Cruncher) | `[EPOCH_CLAIM_RECORD, coordinator_wallet, cruncher_wallet]` | coordinator_pool::ID | ✅ `map_address_to_index_instruction::derive_map_address_pdas()` | Multiple files |
| Epoch Claim Record (Provider) | `[EPOCH_CLAIM_RECORD_PROVIDER, coordinator_pda/wallet, provider_wallet]` | coordinator_pool::ID | ✅ `register_provider_instruction::derive_register_provider_pdas()` | Multiple files |
| Address Index Map Item | `[ADDRESS_INDEX_MAP_ITEM_SEED, wallet]` | coordinator_pool::ID | ❌ None | Multiple files |
| Delegation Record | `[DELEGATION_RECORD, coordinator, delegator]` | coordinator_pool::ID | ❌ None | Multiple files |
| Slash Event | `[SLASH_EVENT_SEED, coordinator, index]` | coordinator_pool::ID | ❌ None | create_slash_event, slash tests |
| Seasons | `[SEASONS_SEED]` | coordinator_pool::ID | ❌ None | ~6 files |

### Staking Program (staking::ID)
| PDA Name | Seeds | Program | Helper Function | Locations |
|----------|-------|---------|----------------|-----------|
| Staking Config | `[STAKING_CONFIG_SEED]` | staking::ID | ❌ None | ~15 files |
| Staking Account | `[STAKING_ACCOUNT_SEED, owner]` | staking::ID | ❌ None | Multiple files |
| Deposit | `[DEPOSIT_SEED, owner]` | staking::ID | ❌ None | Multiple files |
| Deposit Authority | `[DEPOSIT_AUTHORITY_SEED, stake_account]` | staking::ID | ❌ None | Multiple files |
| Voting Target Metadata | `[TARGET_SEED, VOTING_TARGET_SEED]` | staking::ID | ❌ None | init_staking_config_instruction.rs |

### Shared Program (shared::ID)
| PDA Name | Seeds | Program | Helper Function | Locations |
|----------|-------|---------|----------------|-----------|
| Coordinator PDA | `[COORDINATOR_SEED_CONSTANT, wallet]` | shared::ID | ❌ None | Multiple files |
| Cruncher PDA | `["cruncher", wallet]` | shared::ID | ❌ None | 2 test files |
| Checkpoint Claim Record | `[CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, crunch, cruncher_pda]` | shared::ID | ❌ None | 2 test files |

## Issues Found

### 1. Inconsistent PDA Derivation - CRITICAL
**Location**: Provider flow in coordinator_pool
**Issue**: `register_provider.rs` uses `coordinator_pda` in seeds while `claim_crunch_emissions.rs` expects `coordinator_wallet`
**Impact**: Provider claims fail with "Account not found"
**Status**: ❌ Unfixed (AUDIT-31)

### 2. Duplicate PDA Derivations
Many PDAs are derived inline across multiple files instead of using centralized functions. This leads to:
- Code duplication
- Risk of derivation errors
- Difficult maintenance
- No single source of truth

### 3. Missing Helper Functions
The following commonly-used PDAs lack centralized helper functions:
- Pool Config PDA (~20 files)
- Staking Config PDA (~15 files)
- Delegation Record PDA (multiple files)
- Address Index Map Item PDA (multiple files)
- Checkpoint Claim Record PDA (2 test files)
- Deposit PDA (multiple files)
- Staking Account PDA (multiple files)

## Recommendations

1. **Create centralized PDA modules**:
   - `integration-tests/src/coordinator_helpers/pda.rs`
   - `integration-tests/src/coordinator_pool/pda.rs`
   - `integration-tests/src/staking_helpers/pda.rs`
   - `integration-tests/src/shared_helpers/pda.rs`

2. **Migrate all inline PDA derivations** to use centralized functions

3. **Add tests** to verify PDA consistency across the codebase

4. **Fix AUDIT-31**: Update `register_provider.rs` to use coordinator_wallet instead of coordinator_pda

## Files with Most PDA Derivations

1. `src/coordinator_pool/instructions/*.rs` - ~15 instruction files
2. `tests/*.rs` - ~10 test files
3. `src/staking_helpers/instructions/*.rs` - ~5 instruction files
4. `src/coordinator_helpers/*.rs` - Already has some helpers

## Next Steps

1. Create `pda.rs` modules for each program
2. Implement helper functions for all PDAs
3. Update all test and instruction files to use centralized functions
4. Add integration tests to verify PDA derivation consistency
