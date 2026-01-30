use anchor_lang::prelude::*;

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
    #[max_len(50)]
    pub rewards: Vec<CrunchModelReward>,
}

#[account]
#[derive(InitSpace)]
pub struct CrunchModelRewardsClaimRecord {
    pub cruncher_wallet: Pubkey,
    pub last_epoch: u64,
    pub bump: u8,
}
