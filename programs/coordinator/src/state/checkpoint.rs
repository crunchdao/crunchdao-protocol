use anchor_lang::prelude::*;

use crate::constants::MAX_PRIZES_IN_CHECKPOINT;


#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum CheckpointStatus {
    LoadingPrizes,
    LoadedPrizes,
    FullyClaimed
}

#[account]
#[derive(InitSpace)]
pub struct Checkpoint {
    pub status: CheckpointStatus, // We filter on this, so keep it first
    pub crunch: Pubkey, // We filter on this, so keep it here
    pub bump: u8,
    pub coordinator: Pubkey,
    pub index: u16,
    pub timestamp: i64,
    #[max_len(MAX_PRIZES_IN_CHECKPOINT)]
    pub prizes: Vec<CheckpointPrize>,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct CheckpointPrize {
    pub prize: u64,
    pub cruncher_index: u16,
    pub claimed: bool,
}

#[account]
#[derive(InitSpace)]
pub struct CheckpointClaimRecord {
    pub cruncher_index: u16,
    pub crunch: Pubkey,
    pub checkpoint_index: u16,
    pub bump: u8,
}
