use anchor_lang::prelude::*;

pub const MAX_CRUNCHER_NAME_LENGTH_SHARED: u8 = 32;

#[account]
#[derive(InitSpace)]
pub struct Cruncher {
    pub bump: u8,
    pub initialized: bool,
    pub owner: Pubkey,  //the wallet that created the cruncher
    pub wallet: Pubkey, //the wallet that will receive the rewards
    #[max_len(MAX_CRUNCHER_NAME_LENGTH_SHARED)]
    pub name: String,
}
