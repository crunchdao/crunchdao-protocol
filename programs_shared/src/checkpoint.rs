use anchor_lang::prelude::*;

pub const MAX_PRIZES_IN_CHECKPOINT: u16 = 920;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum CheckpointStatus {
    LoadingPrizes,
    LoadedPrizes,
    FullyClaimed,
}

#[account]
#[derive(InitSpace)]
pub struct Checkpoint {
    pub status: CheckpointStatus,
    pub crunch: Pubkey,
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
    //added this field, would be useful to have when validating ownership
    //this means we need to deploy a new program version and old data will be incompatible
    pub owner: Pubkey,
    pub cruncher_index: u16,
    pub crunch: Pubkey,
    pub checkpoint_index: u16,
    pub bump: u8,
}
