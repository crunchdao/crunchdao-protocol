use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct CoordinatorPoolConfig {
    pub coordinator_pool_data: Pubkey,
    pub emission_checkpoints_buffer: Pubkey,
    pub address_index_map: Pubkey,
    pub reward_program_authority: Pubkey,
    pub proposed_reward_program_authority: Option<Pubkey>,
    pub crnch_mint: Pubkey,
    pub base_emission: u64,
    pub slash_custody: Pubkey, //the tokens account where slashed tokens go
    pub coordinator_min_activation_selfstake: u64,
    pub coordinator_min_active_stake: u64,
    pub coordinator_max_effective_stake: u64,
    pub coordinator_fund_pct: u64,
    pub staker_fund_pct: u64,
}
