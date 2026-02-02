use anchor_lang::prelude::*;

use crate::constants::MAX_MODELS_PER_ADVANCE;

#[account]
#[derive(InitSpace)]
pub struct CrunchModelReward {
    pub claimed: bool,
    pub model: Pubkey,
    pub reward_fraction: i64,
    pub cruncher_index: u16,
}

#[account]
#[derive(InitSpace)]
pub struct CrunchModelRewards {
    pub epoch: u64,
    pub crunch: Pubkey,
    pub bump: u8,
    #[max_len(MAX_MODELS_PER_ADVANCE)]
    pub rewards: Vec<CrunchModelReward>,
}

#[account]
#[derive(InitSpace)]
pub struct CrunchModelRewardsClaimRecord {
    pub cruncher_wallet: Pubkey,
    pub last_epoch: u64,
    pub bump: u8,
}
