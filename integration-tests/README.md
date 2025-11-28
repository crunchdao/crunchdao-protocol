# Integration Tests

This directory contains integration tests for the CrunchDAO Protocol using `solana-program-test`.

## Overview

These tests use `solana-program-test`, which provides:
- **Isolated test environments** - Each test gets its own independent BanksClient
- **No shared state** - Tests don't interfere with each other (solving the anchor test global state problem)
- **Fast execution** - No need to spin up a full validator
- **Async/await support** - Uses tokio for async testing

## Running Tests

```bash
# Build programs first
anchor build

# IMPORTANT: Run ONLY integration tests (not unit tests)
BPF_OUT_DIR=../target/deploy cargo test --tests

# Run a specific integration test file
BPF_OUT_DIR=../target/deploy cargo test --test undelegate

# Run a specific test with output
BPF_OUT_DIR=../target/deploy cargo test --test undelegate -- test_basic_setup_without_pool_init --nocapture

# Using the convenience script (recommended)
./run-tests.sh              # Run all integration tests
./run-tests.sh undelegate   # Run specific test file
./run-tests.sh -v           # Run with verbose output

# Note: The BPF_OUT_DIR environment variable tells solana-program-test
# where to find the compiled .so files (coordinator_pool.so, staking.so)
```

### Why `--tests` flag?

- `cargo test` - Runs **all tests** (unit + integration + doc tests)
- `cargo test --tests` - Runs **only integration tests** (files in `tests/` directory)
- `cargo test --test <name>` - Runs a **specific integration test file**

## Test Structure

```
integration-tests/
├── Cargo.toml                      # Package configuration
├── src/
│   ├── lib.rs                      # Module exports
│   ├── setup.rs                    # Test environment setup with ProgramTest
│   ├── coordinator_pool/
│   │   ├── mod.rs
│   │   └── instructions.rs         # Helper functions for coordinator-pool instructions
│   ├── staking_helpers/
│   │   ├── mod.rs
│   │   └── instructions.rs         # Helper functions for staking instructions
│   └── utils/
│       ├── mod.rs
│       ├── token.rs                # SPL token utilities
│       └── helpers.rs              # Common test utilities
└── tests/
    └── undelegate.rs              # Integration tests for undelegate instruction
```

## Writing Tests

Each test is isolated and follows this pattern:

```rust
#[tokio::test]
async fn test_my_feature() {
    // Setup creates a fresh, isolated test environment
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_staking: true,
        init_mint: true,
    }).await;

    // Perform test operations
    add_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &coordinator,
        1000
    ).await.unwrap();

    // Verify state
    let pool_data: CoordinatorPoolData =
        fetch_account_data(&mut ctx.banks_client, &ctx.pool_data_pubkey).await;
    assert_eq!(pool_data.total_delegation, 1000);
}
```

## Key Test Patterns

### Setup
```rust
let mut ctx = setup(SetupProps {
    init_coordinator_pool: true,
    init_staking: true,
    init_mint: true,
}).await;
```

### Adding Delegation
```rust
add_delegation(
    &mut ctx.banks_client,
    &ctx.payer,
    &coordinator_pubkey,
    500_000,
).await.unwrap();
```

### Testing Undelegate with Expected Error
```rust
assert_anchor_error!(
    remove_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &coordinator_pubkey,
        0, // position_index
        amount
    ).await,
    CoordinatorPoolError::CoordinatorMinActivationAmountViolation
);
```

### Verifying State
```rust
let pool_data: CoordinatorPoolData =
    fetch_account_data(&mut ctx.banks_client, &ctx.pool_data_pubkey).await;
assert_eq!(pool_data.self_del_state[index].delta_delegation, expected_value);
```

## Benefits over `anchor test`

1. **No state pollution** - Each test has completely isolated state
2. **Faster** - No validator startup overhead
3. **Parallel execution** - Tests can run in parallel safely
4. **Better debugging** - Clear stack traces and error messages
5. **More reliable** - Tests don't fail due to ordering or shared state issues

## Test Cases

The `undelegate.rs` test file includes three comprehensive tests:

1. `test_undelegate_below_min_with_active_crunch`: Tests that coordinators cannot undelegate below the minimum activation amount when they have an active crunch
2. `test_undelegate_below_min_without_active_crunch`: Tests that coordinators CAN undelegate below minimum when they don't have an active crunch
3. `test_undelegate_with_mixed_total_and_delta`: Tests undelegation with both confirmed and pending delegations

## Current Limitations

- Staking program initialization is disabled due to API changes
- Coordinator-pool tests work independently and don't require staking to be initialized
- Tests require programs to be built first: `anchor build`

## Dependencies

- `solana-program-test = "2.1.0"` - Test framework
- `solana-sdk = "2.1.0"` - Matches project's Solana version
- `tokio` - Async runtime for tests
- `anchor-lang = "0.31.1"` - Anchor framework
- `spl-token = "7.0.0"` - Token program

All dependencies are compatible with the project's current Solana 2.1.0 version.
