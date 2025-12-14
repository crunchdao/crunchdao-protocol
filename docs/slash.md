## Core Accounts

1. `SlashEvent`: PDA `[b"slash-event", coordinator, index]` holding `{epoch, slash_ratio, slash_custody, coordinator}` for a single scheduled slash.
2. `CoordinatorPoolConfig.slash_custody`: SPL token account owned by the reward program authority that permanently receives all slashed funds.
3. `DelegationRecord`: PDA `[b"delegation_record", coordinator, stake_account]` tracking `last_epoch` and `next_slash_event_index` for each (coordinator, delegator stake account) pair. It must exist before any slash can execute.

## Slashing rules

1. When a slash happens both coordinator and delegates on the coordinator are punished by reducing their stake amounts
2. Slashes only affect future rewards - not historical rewards already earned. Delegators must claim any unclaimed rewards from previous epochs before a slash can be executed.
3. Slashes can only be executed in the epoch when the slash event was created. This ensures timely response to misbehavior. 

## Workflow

1. **Create Slash Event (admin-only)**: The reward program authority calls `create_slash_event` after ensuring `coordinator_pool_data.num_slash_events[coordinator] == index`. This snapshots the current epoch and increments the coordinator’s event counter.
2. **Initialize Delegation Records**: Delegation records are created via `claim` so executors must ensure every stake account has claimed before attempting `slash`. 
3. **Execute Slash (permissionless)**: Anyone can call `slash(coordinator, index)` for a particular stake account in the same epoch the event was created. The instruction enforces sequential processing (`delegation_record.next_slash_event_index`) and skips if the epoch already advanced.
4. Slashes should be executed by an external process that monitors slash events and when a new event is detected should go over all stakers to slash them one by one.  Because it is permissionless, no keys are needed in this process.
5. **Effects of Slash**:
   - Calls `staking::slash_account` to reduce every position targeting that coordinator by `slash_ratio`. The CPI transfers the slashed tokens from the stake account’s deposit custody to the global `slash_custody`.
   - `CoordinatorPoolData.apply_slash` immediately subtracts the slashed amounts from the coordinator’s self/delegated totals (locked and preunlocking) so rewards stop accruing.
6. **Claim Path Interaction**: Claiming rewards advances the delegation record to the current epoch. Running `slash` will be blocked when the DelegationRecord is not up to date. This relates to rules 2. The claim also needs to be permissionless so that external executors can call claim when they are blocked from slashing the account.



