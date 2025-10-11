use anchor_lang::prelude::*;


#[account]
#[derive(InitSpace)]
pub struct CoordinatorConfig {
    pub bump: u8,
    pub coordinator_admin_authority: Pubkey,
    pub proposed_coordinator_admin_authority: Option<Pubkey>,
    pub reward_program_authority: Pubkey, // unused for now
    pub slash_custody: Pubkey,            // unused for now
    pub usdc_mint: Pubkey,
    pub burn_margin_percentage: u8,
    pub foundation_margin_percentage: u8,
    pub foundation_wallet: Pubkey,
    pub burn_wallet: Pubkey,
    pub claim_expiry_seconds: u32, //number of seconds claims can be claimed after checkpoint is created
}
