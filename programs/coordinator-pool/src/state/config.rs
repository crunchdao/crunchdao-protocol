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
    pub slash_custody: Pubkey, //the token account where slashed tokens go
    pub coordinator_min_activation_selfstake: u64,
    pub coordinator_min_active_stake: u64,
    pub coordinator_max_effective_stake: u64,
    pub coordinator_fund_pct: u64,
    pub staker_fund_pct: u64,
    /// Maximum slash ratio that can be applied to delegator stake (on 1_000_000 = 100% scale).
    /// Enforced in create_slash_event to protect passive delegators from disproportionate slashing.
    /// Default: 300_000 (30%), matching the highest delegator slash tier in the tokenomics spec.
    pub max_delegator_slash_ratio: u64,
}
