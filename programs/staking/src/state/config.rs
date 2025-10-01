use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct StakingConfig {
    pub bump: u8,
    pub crnch_mint: Pubkey,
    pub staking_admin_authority: Pubkey,
    //pub bonding_curve_coefficient: u64,
    pub match_percentage: u8, // e.g. 20 => 20%
    pub crnch_governance_realm: Pubkey,
}
