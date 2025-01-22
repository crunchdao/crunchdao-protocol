use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Cruncher {
    pub authority: Pubkey,
    #[max_len(32)]
    pub slug: String,
    #[max_len(32)]
    pub name: String,
    #[max_len(64)]
    pub description: String,
}
