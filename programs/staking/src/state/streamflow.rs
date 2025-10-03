use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct StreamflowMetadata {
    pub streamflow_owner_wallet: Pubkey,
    pub streamflow_address: Pubkey,
    pub bump: u8,
}
