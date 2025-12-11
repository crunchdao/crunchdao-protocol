use {
    anchor_lang::prelude::{borsh::BorshSchema, *},
    std::fmt::{self, Debug},
};

#[repr(u8)]
#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum PositionState {
    LOCKING,
    LOCKED,
    PREUNLOCKING, // When undelegated, this state indicates it is waiting to be unlocked
    UNLOCKING,    //then the next epoch it will be unlocking
    UNLOCKED,     //and after another epoch it moves to UNLOCKED
}

/*
Cooldown TODOs

  - programs/staking/src/utils/risk.rs:4-17 – Rework validate to take current_epoch and subtract only positions whose get_current_position is still LOCKING, LOCKED, or
    PREUNLOCKING. This is the core change that makes pre-unlocking/unlocking states actually free withdrawable balance once they complete.
  - programs/staking/src/instructions/withdraw.rs:1-78 – After fixing validate, thread the epoch and staking metadata through withdraw so both the pre-transfer check and the
    post-transfer invariant use the epoch-aware logic.
  - programs/staking/src/state/staking_positions_dynamic.rs:205-229 – Update get_target_exposure / get_total_exposure (and any other helpers) to call
    position.get_current_position(current_epoch) and skip entries that have progressed to UNLOCKED. All callers should pass the current epoch so cooled-down stake stops
    counting toward exposure.
  - programs/staking/src/instructions/close_position.rs:100-190 – Re-enable governance-style bookkeeping when a voting position starts unlocking (once TargetMetadata helpers
    exist) and, in the meantime, ensure the instruction emits events or comments noting that cooldown progression is only tracked locally.
  - programs/staking/src/state/staking_positions_dynamic.rs:231-278 – Extend merge_target_positions to delete positions whose current state is UNLOCKED before attempting
    merges, mirroring the reference behavior so finished cooldowns free array slots and no longer contribute to exposure.

  These are the main pieces needed to keep local cooldown handling in sync with the governance repo’s position lifecycle while ignoring the governance/voter-weight paths for
  now.
*/

impl std::fmt::Display for PositionState {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{self:?}")
    }
}

#[derive(
    AnchorSerialize, AnchorDeserialize, InitSpace, Debug, Clone, Copy, BorshSchema, PartialEq, Eq,
)]
#[cfg_attr(test, derive(Hash))]
pub enum Target {
    Voting,
    Coordinator,
}

#[derive(
    AnchorSerialize, AnchorDeserialize, InitSpace, Debug, Clone, Copy, BorshSchema, PartialEq, Eq,
)]
#[cfg_attr(test, derive(Hash))]
pub enum TargetWithParameters {
    CoordinatorPool {
        #[allow(dead_code)] //this attribute is used from other crates, so it is not really unused
        coordinator: Pubkey,
    },
    Voting,
}

impl TargetWithParameters {
    pub fn get_target(&self) -> Target {
        match *self {
            TargetWithParameters::CoordinatorPool { .. } => Target::Coordinator,
            TargetWithParameters::Voting => Target::Voting,
        }
    }
}
