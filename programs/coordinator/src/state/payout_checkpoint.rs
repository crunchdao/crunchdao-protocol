use anchor_lang::prelude::*;

use crate::constants::MAX_EXTERNAL_ID_LENGTH;

pub const MAX_PRIZES: u8 = 15;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum CheckpointStatus {
    Initialized,
    Running,
    Finished,
    StakingRewardsProcessed,
}

#[account]
#[derive(InitSpace)]
pub struct PayoutCheckpoint {
    pub status: CheckpointStatus, // We filter on this, so keep it first
    pub bump: u8,
    pub owner: Pubkey,
    pub crunch: Pubkey,
    pub index: u16,
    pub start_timestamp: u64,
    pub end_timestamp: u64,
    #[max_len(MAX_PRIZES)]
    pub prizes: Vec<PayoutCheckpointPrize>,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct PayoutCheckpointPrize {
    pub prize: u64,
    pub player: Pubkey,
    pub processed: bool,
    #[max_len(MAX_EXTERNAL_ID_LENGTH)]
    pub external_id: String,
}
