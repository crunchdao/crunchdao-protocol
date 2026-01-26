use anchor_lang::prelude::*;

pub const MODELS_PER_SHARD: u32 = 200;

#[account]
#[derive(InitSpace)]
pub struct PoolHeader {
    pub crunch: Pubkey,
    pub staking_threshold: u64,
    pub c_fac: u64,
    pub mm_fuc: u64,
    pub num_models: u32,
    pub total_stake: u64,
    pub total_effective_stake: u64,
}

impl PoolHeader {
    pub const LEN: usize = 8 + // discriminator
                           32 + // crunch
                           8 +  // staking_threshold
                           8 +  // c_fac
                           8 +  // mm_fuc
                           4 +  // num_models
                           8 +  // total_stake
                           8; // total_effective_stake
}

#[account]
#[derive(InitSpace)]
pub struct ModelShard {
    pub pool: Pubkey,
    pub shard_index: u32,
    #[max_len(200)]
    pub models: Vec<DelegationState>,
}

impl ModelShard {
    pub const MAX_SIZE: usize = 8 +  // discriminator
                                32 + // pool
                                4 +  // shard_index
                                4 +  // vec length
                                (200 * DelegationState::LEN); // models
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq, InitSpace)]
pub struct DelegationState {
    pub model: Pubkey,
    pub total_stake: u64,
    pub delta_stake: i64,
}

impl DelegationState {
    pub const LEN: usize = 32 + 8 + 8; // model + total_stake + delta_stake
}

// Helper functions
pub fn get_shard_index(num_models: u32) -> u32 {
    num_models / MODELS_PER_SHARD
}

pub fn get_position_in_shard(num_models: u32) -> u32 {
    num_models % MODELS_PER_SHARD
}

#[error_code]
pub enum CrunchModelPoolError {
    #[msg("Model not found in shard")]
    ModelNotFound,
    #[msg("Shard is full")]
    ShardFull,
}
