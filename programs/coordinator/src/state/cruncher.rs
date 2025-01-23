use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Cruncher {
    pub owner: Pubkey, //the wallet that created the cruncher
    #[max_len(32)]
    pub name: String,
    pub bump: u8
}