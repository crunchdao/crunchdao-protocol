use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Cruncher {
    pub bump: u8,
    pub initialized: bool,
    pub owner: Pubkey, //the wallet that created the cruncher
    pub wallet: Pubkey, //the wallet that will receive the rewards
    #[max_len(32)]
    pub name: String,
    
}