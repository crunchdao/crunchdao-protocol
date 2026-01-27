use anchor_lang::prelude::*;

pub const MODELS_PER_SHARD: u8 = 200;

#[account]
#[derive(InitSpace)]
pub struct CrunchModelPool {
    pub crunch: Pubkey,
    pub staking_threshold: u64,
    pub c_fac: u64,
    pub mm_fuc: u64,
    pub num_models: u16,
    pub total_stake: u64,
    pub total_effective_stake: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct CrunchModelShard {
    pub pool: Pubkey,
    pub shard_index: u8,
    #[max_len(MODELS_PER_SHARD)]
    pub models: Vec<CrunchModelDelegationState>,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq, InitSpace)]
pub struct CrunchModelDelegationState {
    pub model: Pubkey,
    pub total_stake: u64,
    pub delta_stake: i64,
}

// Helper functions
pub fn get_shard_index(num_models: u16) -> u8 {
    (num_models / MODELS_PER_SHARD as u16) as u8
}

pub fn get_position_in_shard(num_models: u16) -> u8 {
    (num_models % (MODELS_PER_SHARD as u16)) as u8
}
