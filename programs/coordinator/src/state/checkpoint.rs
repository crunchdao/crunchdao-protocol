use anchor_lang::prelude::*;

//the cutoff for transaction size is around 80
//over that you get the error
//Transaction too large: 1242 > 1232
pub const MAX_PRIZES: u8 = 80;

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
    pub owner: Pubkey,
    pub index: u16,
    pub timestamp: i64,
    #[max_len(MAX_PRIZES)]
    pub prizes: Vec<CheckpointPrize>,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct CheckpointPrize {
    pub prize: u64,
    pub cruncher_index: u16,
}

#[account]
#[derive(InitSpace)]
pub struct CheckpointClaimRecord {
    pub cruncher_index: u16,
    pub crunch: Pubkey,
    pub checkpoint_index: u16,
    pub bump: u8,
}
