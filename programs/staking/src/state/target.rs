use {
    crate::error::ErrorCode,
    anchor_lang::prelude::{borsh::BorshSchema, *},
    std::convert::TryInto,
};

/// This represents a target that users can stake to
/// Currently we store the last time the target account was updated, the current locked balance
/// and the amount by which the locked balance will change in the next epoch
#[account]
#[derive(BorshSchema, PartialEq)]
pub struct TargetMetadata {
    pub bump: u8,
    pub last_update_at: u64,
    pub prev_epoch_locked: u64, // locked amount in the previous epoch
    pub locked: u64,
    pub delta_locked: i64, // locked = locked + delta_locked for the next epoch
}
