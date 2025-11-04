use anchor_lang::prelude::*;

use crate::constants::MAX_CRUNCHER_NAME_LENGTH;

#[account]
#[derive(InitSpace)]
pub struct Cruncher {
    pub bump: u8,
    pub initialized: bool,
    pub owner: Pubkey,  //the wallet that created the cruncher
    pub wallet: Pubkey, //the wallet that will receive the rewards
    #[max_len(MAX_CRUNCHER_NAME_LENGTH)]
    pub name: String,
}

#[account]
#[derive(InitSpace)]
pub struct CrunchRegistrationState {
    pub bump: u8,
    pub crunch: Pubkey,
    pub next_index: u16,
}
