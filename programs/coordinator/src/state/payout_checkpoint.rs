use anchor_lang::prelude::*;

use crate::constants::MAX_EXTERNAL_ID_LENGTH;

pub const MAX_PRIZES: u8 = 15;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum CheckpointStatus {
    Initialized,
    FullyClaimed
}

#[account]
#[derive(InitSpace)]
pub struct PayoutCheckpoint {
    pub status: CheckpointStatus, // We filter on this, so keep it first
    pub crunch: Pubkey, // We filter on this, so keep it here
    pub bump: u8,
    pub owner: Pubkey,
    pub index: u16,
    pub timestamp: i64,
    #[max_len(MAX_PRIZES)]
    pub prizes: Vec<PayoutCheckpointPrize>,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct PayoutCheckpointPrize {
    pub prize: u64,
    pub model: Pubkey,
    pub cruncher: Pubkey,
    #[max_len(MAX_EXTERNAL_ID_LENGTH)]
    pub external_id: String,
}

#[account]
#[derive(InitSpace)]
pub struct PayoutClaimRecord {
    pub bump: u8,
    pub cruncher: Pubkey,
    pub crunch: Pubkey,
    pub checkpoint_index: u16,
}
