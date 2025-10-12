use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Season {
    pub start_epoch: u64,
    pub end_epoch: u64,
    pub epoch_emission: u64,
    #[max_len(20)]
    pub coordinators: Vec<Pubkey>,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone)]
pub struct Seasons {
    pub bump: u8,
    #[max_len(12)]
    pub seasons: Vec<Season>,
}
