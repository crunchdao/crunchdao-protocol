use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct StakingConfig {
    pub bump: u8,
    pub crnch_mint: Pubkey,
    pub staking_admin_authority: Pubkey,
    pub proposed_staking_admin_authority: Option<Pubkey>,
    pub pool_authority: Pubkey,
    //pub bonding_curve_coefficient: u64,
    pub crnch_governance_realm: Pubkey,
}
