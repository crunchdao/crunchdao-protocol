# Epoch Handling: Coordinator Pool vs Crunch Model Staking

## Overview

This document describes the intended epoch semantics for crunch model staking and how they align with `CoordinatorPool::advance`.

The core principle is: **advance processes the epoch that just ended**, computes rewards using the **total stake at the end of that epoch**, then **folds deltas** to prepare for the next epoch.

## Coordinator Pool (Reference Behavior)

`CoordinatorPool::advance` uses the following model:

1. Process the **epoch that just ended** (`epoch_advance_from = last_updated_epoch`).
2. Compute rewards based on the **stake snapshot for that epoch**.
3. Fold delta delegation into totals.
4. Increment `last_updated_epoch` to prepare for the next epoch.

This ensures rewards correspond to the epoch that just concluded and that the system is ready for the next epoch.

## Crunch Model Staking (Aligned Behavior)

`crunch_model_advance` follows the same model:

1. **Guard:** `current_epoch > last_updated_epoch`.
2. **Rewards:** compute rewards for the epoch that just ended (`last_updated_epoch`).
3. **Stake snapshot:** use total stake **at end of epoch** = `total_stake + delta_stake`.
4. **Fold:** advance delegations after rewards are computed.
5. **Advance:** increment `last_updated_epoch` to `last_updated_epoch + 1`.

### Initialization

`initialize_crunch_model_pool` sets `last_updated_epoch` to **current_epoch - 1** so the pool must be advanced once before staking. This mirrors coordinator pool behavior and keeps `assert_up_to_date` consistent.

### Rewards PDA and Claim Epoch

Rewards are stored under the PDA seeded by the epoch that was just processed (`last_updated_epoch`). Claims read that same epoch and advance the claim record afterward.

This mirrors coordinator pool behavior and avoids off-by-one mismatches.

## Why This Matters

- Rewards must reflect the stake **in the epoch being rewarded**.
- Folding before reward calculation would make stake from the next epoch leak into the previous epoch’s rewards.
- Enforcing the epoch boundary prevents multiple advances within a single epoch.

## Practical Implications

- Callers must ensure time has advanced before calling `crunch_model_advance`.
- In tests, you may need to warp the clock or otherwise advance the epoch before running `crunch_model_advance`.
