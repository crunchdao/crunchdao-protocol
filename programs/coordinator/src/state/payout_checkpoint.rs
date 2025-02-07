use anchor_lang::prelude::*;

pub const MAX_PRIZES: u8 = 10;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum CheckpointStatus {
    Initialized,
    Running,
    Finished,
}

#[account]
#[derive(InitSpace)]
pub struct PayoutCheckpoint {
    pub bump: u8,
    pub status: CheckpointStatus,
    pub owner: Pubkey,
    pub start_timestamp: u64,
    pub end_timestamp: u64,
    #[max_len(MAX_PRIZES)]
    pub prizes: Vec<PayoutCheckpointPrize>

}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct PayoutCheckpointPrize {
    pub prize: u64,
    pub player: Pubkey,
    pub processed: bool,
    #[max_len(36)]
    pub external_id: String
}