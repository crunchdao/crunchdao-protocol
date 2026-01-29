# PDA Centralization Migration Guide

This guide explains how to migrate from inline PDA derivations to using the centralized PDA modules.

## Available PDA Modules

### 1. Coordinator Program
**Module**: `integration_tests::coordinator_helpers::instructions::helpers`

```rust
use integration_tests::coordinator_helpers::instructions::helpers;

// Old way (inline derivation)
let config = Pubkey::find_program_address(&[CONFIG_SEED.as_bytes()], &coordinator::ID).0;

// New way (centralized)
let config = helpers::config_pda();

// Available functions:
helpers::config_pda() -> Pubkey
helpers::coordinator_pda(owner: &Pubkey) -> Pubkey
helpers::crunch_pda(name: &str) -> Pubkey
helpers::reward_vault_pda(crunch: &Pubkey) -> (Pubkey, u8)
helpers::reward_vault_authority_pda(crunch: &Pubkey) -> (Pubkey, u8)
helpers::smp_hotkey_pda(owner: &Pubkey) -> (Pubkey, u8)
```

### 2. Coordinator Pool Program
**Module**: `integration_tests::coordinator_pool::pda`

```rust
use integration_tests::coordinator_pool::pda;

// Old way
let pool_config = Pubkey::find_program_address(
    &[COORDINATOR_POOL_CONFIG.as_bytes()],
    &coordinator_pool::ID
).0;

// New way
let pool_config = pda::pool_config_pda();

// Available functions:
pda::pool_config_pda() -> Pubkey
pda::seasons_pda() -> Pubkey
pda::epoch_claim_record_cruncher_pda(coordinator_wallet, cruncher_wallet) -> (Pubkey, u8)
pda::epoch_claim_record_provider_pda(coordinator_wallet, provider_wallet) -> (Pubkey, u8)
pda::address_index_map_item_pda(wallet) -> (Pubkey, u8)
pda::delegation_record_pda(coordinator, delegator) -> (Pubkey, u8)
pda::slash_event_pda(coordinator, index) -> (Pubkey, u8)
```

### 3. Staking Program
**Module**: `integration_tests::staking_helpers::pda`

```rust
use integration_tests::staking_helpers::pda;

// Old way
let staking_config = Pubkey::find_program_address(
    &[STAKING_CONFIG_SEED.as_bytes()],
    &staking::ID
).0;

// New way
let staking_config = pda::staking_config_pda();

// Available functions:
pda::staking_config_pda() -> Pubkey
pda::staking_account_pda(owner) -> (Pubkey, u8)
pda::deposit_pda(owner) -> (Pubkey, u8)
pda::deposit_authority_pda(stake_account) -> (Pubkey, u8)
pda::voting_target_metadata_pda() -> (Pubkey, u8)
```

### 4. Shared Program
**Module**: `integration_tests::shared_helpers::pda`

```rust
use integration_tests::shared_helpers::pda;

// Old way
let (coordinator_pda, _) = Pubkey::find_program_address(
    &[COORDINATOR_SEED_CONSTANT.as_bytes(), wallet.as_ref()],
    &shared::ID,
);

// New way
let (coordinator_pda, _) = pda::coordinator_pda(wallet);

// Available functions:
pda::coordinator_pda(wallet) -> (Pubkey, u8)
pda::cruncher_pda(wallet) -> (Pubkey, u8)
pda::checkpoint_claim_record_pda(crunch, cruncher_pda) -> (Pubkey, u8)
```

## Example: Migrating cruncher_full_lifecycle_test.rs

### Before (Inline Derivations)

```rust
// Derive coordinator PDA
let (coordinator_pda, _) = Pubkey::find_program_address(
    &[
        COORDINATOR_SEED_CONSTANT.as_bytes(),
        coordinator_wallet.as_ref(),
    ],
    &shared::ID,
);

// Derive crunch PDA
let crunch_name = "test_crunch";
let crunch_pubkey = crunch_pda(crunch_name);  // Already using helper!

// Derive epoch claim record
let (epoch_claim_record_pda, _) = Pubkey::find_program_address(
    &[
        EPOCH_CLAIM_RECORD.as_bytes(),
        coordinator_wallet.as_ref(),
        cruncher_wallet.as_ref(),
    ],
    &coordinator_pool::ID,
);
```

### After (Centralized Derivations)

```rust
use integration_tests::{
    coordinator_pool::pda as pool_pda,
    shared_helpers::pda as shared_pda,
};

// Derive coordinator PDA
let (coordinator_pda, _) = shared_pda::coordinator_pda(&coordinator_wallet);

// Derive crunch PDA (already using helper)
let crunch_name = "test_crunch";
let crunch_pubkey = crunch_pda(crunch_name);

// Derive epoch claim record
let (epoch_claim_record_pda, _) = pool_pda::epoch_claim_record_cruncher_pda(
    &coordinator_wallet,
    &cruncher_wallet,
);
```

## Migration Checklist

For each test file:

- [ ] Import the appropriate PDA modules at the top of the file
- [ ] Replace all `Pubkey::find_program_address` calls with centralized functions
- [ ] Remove unused constant imports that were only used for PDA derivation
- [ ] Verify the test still compiles and passes
- [ ] Check for any custom PDA derivations that might not be in the centralized modules

## Benefits

1. **Single Source of Truth**: All PDA derivations are in one place per program
2. **Consistency**: Reduces risk of derivation errors
3. **Maintainability**: Easy to update PDA derivations across the entire codebase
4. **Documentation**: PDA modules include inline documentation explaining the derivation
5. **Testing**: Each PDA module includes tests verifying consistency
6. **Type Safety**: Functions ensure correct parameter types

## Common Patterns

### Pattern 1: Deriving Related PDAs

```rust
// For checkpoint claim records, derive the cruncher PDA first
let (cruncher_pda, _) = shared_pda::cruncher_pda(&cruncher_wallet);
let (claim_record_pda, bump) = shared_pda::checkpoint_claim_record_pda(
    &crunch_pubkey,
    &cruncher_pda,
);
```

### Pattern 2: Using Multiple PDA Modules

```rust
use integration_tests::{
    coordinator_helpers::instructions::helpers as coord_pda,
    coordinator_pool::pda as pool_pda,
    staking_helpers::pda as staking_pda,
    shared_helpers::pda as shared_pda,
};

// Now you can use all PDA functions with clear prefixes
let config = coord_pda::config_pda();
let pool_config = pool_pda::pool_config_pda();
let staking_config = staking_pda::staking_config_pda();
let (coordinator, _) = shared_pda::coordinator_pda(&wallet);
```

### Pattern 3: Extracting Both PDA and Bump

```rust
// When you need the bump seed
let (pda, bump) = pool_pda::delegation_record_pda(&coordinator, &delegator);

// When you only need the PDA (for functions that return just Pubkey)
let config = pool_pda::pool_config_pda();
```

## Next Steps

1. Update `cruncher_full_lifecycle_test.rs` to use centralized PDAs
2. Update `epoch_claim_record_lifecycle_test.rs` to use centralized PDAs
3. Update all instruction helper files in `src/coordinator_pool/instructions/*.rs`
4. Update all instruction helper files in `src/staking_helpers/instructions/*.rs`
5. Update remaining test files

## Notes

- The `crunch_pda()` function in `coordinator_helpers::instructions::helpers` already existed and is being used
- The `coordinator_pda()` function also already existed
- New functions have been added to cover all commonly-used PDAs
- All PDA modules include comprehensive tests
