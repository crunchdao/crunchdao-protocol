# Multi-Party Epoch Emissions — Checkpoint-Centric Flow

This document describes a multi-bucket emission design in which staking rewards remain aggregated until checkpoints finalize. The approach keeps season-level emissions configurable while minimizing the number of on-chain accounts and maintaining the current checkpoint UX.

## 1. High-Level Flow

1. **Season (or pool) configuration** defines `epoch_emission` and bucket percentages (`staking_pct`, `cruncher_pct`, `compute_pct`). Percentages can live in the season struct or, if governance wants them fixed across seasons, in `CoordinatorPoolConfig`. These values determine how much CRNCH each bucket receives per epoch; this document focuses on the cruncher/staking rewards portion.
2. **During `advance`** the coordinator-pool program transfers `epoch_emission × cruncher_pct` into a coordinator-owned `staking_reward_vault`, then immediately performs a CPI into the coordinator program so it can append an entry to the per-checkpoint PDA that tracks pending epoch emissions for the active season.
3. **Staking rewards distribution** (off-chain during checkpoint creation):
   - Loads cruncher rankings/prices and writes checkpoint data plus `CheckpointPrices`.
   - Aggregates all pending epoch emission entries covered by the checkpoint, sums them, and records the linkage for auditability.
   - Writes a single `CheckpointStakingRewards` PDA that stores the staking reward assigned to each rewarded cruncher (top N only) and sets the checkpoint status to `StakingRewardsLoaded`.
4. **Claiming**: The `checkpoint_claim` instruction loads both the checkpoint PDA (`Checkpoint`/`CheckpointPrices`) and the `CheckpointStakingRewards` PDA. It verifies the caller’s `cruncher_index`, transfers the reward, and flips the `claimed` flag.

## 2. Data Structures

```rust
seeds = "epoch_staking_emissions", crunch.key, crunch.last_checkpoint_index + 1
pub struct EpochStakingEmissions {
    pub crunch: Pubkey,
    pub checkpoint_index: u16,
    pub emissions: Vec<StakingEmission>,
}

pub struct StakingEmission {
    pub epoch: u64,
    pub amount: u64,
}

seeds = "checkpoint_staking_rewards", crunch.key, crunch.last_checkpoint_index + 1
pub struct CheckpointStakingRewards {
    pub crunch: Pubkey,
    pub index: u16,
    pub rewards: Vec<CheckpointStakingReward>,
}

pub struct CheckpointStakingReward {
    pub claimed: bool,
    pub cruncher_index: u16,
    pub reward: u64,
}
```

- `EpochStakingEmissions` is a coordinator-program PDA that accumulates each epoch’s staking allocation. The coordinator-pool program feeds it via CPI on every `advance`. When a checkpoint finalizes, the off-chain service sums the entries related to the checkpoint.
- `CheckpointStakingRewards` mirrors `CheckpointPrices` in shape: exactly one PDA per checkpoint storing the cruncher rewards for that checkpoint. `cruncher_index` values refer to the indices defined in `CheckpointPrices`.

## 3. Detailed Steps

### 3.1 Epoch Advancement (on-chain)

1. Run the coordinator-pool `advance` instruction.
2. Compute `staking_amount = epoch_emission × cruncher_pct`.
3. Transfer `staking_amount` from `pool_reward_custody` into `staking_reward_vault`.
4. Invoke the coordinator program via CPI so it can append `StakingEmission { epoch, amount: staking_amount }` to the `EpochStakingEmissions` PDA tied to the current season/checkpoint.

### 3.2 Checkpoint Creation (off-chain driver)

1. Ingest rankings/prices and write the checkpoint plus `CheckpointPrices`.
2. Read `EpochStakingEmissions` and sum the relevant emission amounts.
3. No extra token movement is required during this phase because the coordinator vault already holds the per-epoch transfers from `advance`.
4. Map checkpoint ranks to staking rewards:
   - Apply governance-approved weights to derive payouts.
   - Create `CheckpointStakingRewards { crunch, index, rewards }`.
5. Update checkpoint metadata status to `StakingRewardsLoaded` (or equivalent ready state).
6. Instruction sizing: Writing checkpoint payouts plus staking rewards should fit under Solana’s 32 KB instruction heap limit. If the combined writes exceed that budget, split the process into multiple transactions and use checkpoint status transitions to ensure the first write succeeds before the second runs (and to detect partial failures).

### 3.3 Web2 Export (off-chain)

1. The existing Web2/3 bridge ingests the finalized checkpoint plus its `CheckpointStakingRewards`.
2. It writes payout records or API responses that include separate line items for the traditional checkpoint prize and the staking reward so the tournament site can display both.

### 3.4 Claiming Rewards (on-chain)

1. Cruncher calls `checkpoint_claim`.
2. The instruction loads `Checkpoint` / `CheckpointPrices` and `CheckpointStakingRewards`, checks `rewards[cruncher_index].claimed == false`, transfers the USDC (or prize token) from the existing reward vault, then transfers the staking reward from `staking_reward_vault` into the cruncher’s ATA, and sets `claimed = true`.
3. Both payouts execute in one transaction so the UX remains unchanged.

## 4. Properties & Considerations
- **Decoupled checkpoint pipeline**: The checkpoint remains on-chain but is only exported to web2/off-chain surfaces after staking rewards finish loading, preventing partially funded checkpoints from being displayed.
- **Account sizing**: The exact layout/space required for `CheckpointStakingRewards` depends on how many staking reward entries governance opts to pay out. If the data exceeds Solana’s instruction/account limits you can split writes across multiple transactions, tune the payout list length, or shard checkpoints per network.
- **Audit trail**: `EpochStakingEmissions` records which epochs funded each checkpoint.
- **Other buckets**: Extending the pattern to compute providers or other actors is possible, but depends on who claims the rewards (e.g., compute providers vs. coordinators); that decision drives how and where the claim UI is surfaced for those participants.
- **Web2 export**: Because staking rewards live in a single `CheckpointStakingRewards` PDA per checkpoint, the web2 tournament hub can mirror checkpoints as it does today and simply include an additional “staking reward” line item per cruncher when rendering payout details.
