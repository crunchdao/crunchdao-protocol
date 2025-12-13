## Core Accounts

1. `SlashEvent`: PDA `[b"slash-event", coordinator, index]` holding `{epoch, slash_ratio, slash_custody, coordinator}` for a single scheduled slash.
2. `CoordinatorPoolConfig.slash_custody`: SPL token account owned by the pool config PDA that permanently receives all slashed funds.
3. `DelegationRecord`: PDA `[b"delegation_record", coordinator, stake_positions]` tracking `last_epoch` and `next_slash_event_index` for each (coordinator, delegator stake account) pair. It must exist before any slash can execute.

## Slashing rules

1. When a slash happens both coordinator and delegates on the coordinator are punished by reducing their stake amounts
2. Slashes only affect future rewards - not historical rewards already earned. Delegators must claim any unclaimed rewards from previous epochs before a slash can be executed.
3. Slashes can only be executed in the epoch when the slash event was created. This ensures timely response to misbehavior, creates predictable risk windows for delegators, and prevents strategic gaming of slash timing.

## Workflow

1. **Create Slash Event (admin-only)**: The reward program authority calls `create_slash_event(coordinator, index, slash_ratio, slash_custody)` after ensuring `coordinator_pool_data.num_slash_events[coordinator] == index`. This snapshots the current epoch and increments the coordinator’s event counter.
2. **Initialize Delegation Records**: Delegation records are lazily created (via `claim` or the same seeds) so executors must ensure every stake account for that coordinator has a PDA before attempting `slash`. Without it, the instruction fails the seeds constraint.
3. **Execute Slash (permissionless)**: Anyone can call `slash(coordinator, index)` for a particular stake account in the same epoch the event was created. The instruction enforces sequential processing (`delegation_record.next_slash_event_index`) and skips silently if the epoch already advanced.
4. **Effects of Slash**:
   - Calls `staking::slash_account` to reduce every position targeting that coordinator by `slash_ratio`. The CPI transfers the slashed tokens from the stake account’s deposit custody to the global `slash_custody`.
   - `CoordinatorPoolData.apply_slash` immediately subtracts the slashed amounts from the coordinator’s self/delegated totals (locked and preunlocking) so rewards stop accruing.
5. **Claim Path Interaction**: Claiming rewards advances the delegation record to the current epoch. The `next_slash_event_index` field in `DelegationRecord` tracks which slash events have been processed for each stake account. The `slash` instruction enforces sequential processing by requiring `delegation_record.next_slash_event_index == index` and increments it after execution.
6. **Coverage**: To fully penalize a coordinator in a given epoch, `slash` must be executed for every delegator stake account that had exposure. Because it is permissionless, watchdogs can schedule batches that iterate over all known stake accounts during the slash window.




