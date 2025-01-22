use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct StakingConfig {
    pub bump: u8,
    pub crnch_mint: Pubkey,
    //pub reward_vault: Pubkey,
    //pub reward_vault_authority: Pubkey,

    //pub reward_payout_ration: u8,
    //pub bonding_curve_coefficient: u64,
}
