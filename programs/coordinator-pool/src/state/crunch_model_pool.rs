use {
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
};

const MAX_MODELS_IN_SMALL_POOL: usize = 100;
// const MAX_MODELS_IN_MEDIUM_POOL: usize = 500;
// const MAX_MODELS_IN_BIG_POOL: usize = 1000;

#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, PartialEq, Eq)]
#[repr(C)]
pub struct DelegationState {
    model: Pubkey,
    pub total_stake: u64,
    pub delta_stake: i64,
}

#[account(zero_copy)]
#[repr(C)]
pub struct CrunchModelPool {
    pub crunch: Pubkey,
    pub staking_threshold: u64,
    pub c_fac: u64,
    pub mm_fuc: u64,
    pub model_stake: [DelegationState; MAX_MODELS_IN_SMALL_POOL],
}
