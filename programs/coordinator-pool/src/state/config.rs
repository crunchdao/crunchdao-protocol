use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct CoordinatorPoolConfig {
    pub coordinator_pool_data: Pubkey,
    pub reward_program_authority: Pubkey,
    pub proposed_reward_program_authority: Option<Pubkey>,
    pub crnch_mint: Pubkey,
    pub y: u64, //TODO, this will become the base emission at some point.
    pub slash_custody: Pubkey,
    pub coordinator_min_activation_amount: u64,
}
