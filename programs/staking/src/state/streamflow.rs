use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct StreamflowVestingContractMetadata {
    pub wallet: Pubkey,
    pub streamflow_metadata: Pubkey,
    pub bump: u8,
}
