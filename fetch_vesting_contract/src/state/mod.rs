use anchor_lang::prelude::*;

#[account]
pub struct StreamMapping {
    pub wallet: Pubkey,
    pub stream_metadata: Pubkey,
    pub bump: u8,
    pub last_withdrawn_at: u64,
}
