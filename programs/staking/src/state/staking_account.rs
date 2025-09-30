use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct StakingAccount {
    pub authority_bump: u8, // TODO: naming inconcise
    pub user_key: Pubkey,
    pub coordinator_key: Pubkey,
    pub voter_bump: u8,
    pub bump: u8,
}
