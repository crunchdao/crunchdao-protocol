use anchor_lang::prelude::*;

use crate::constants::{
    MAX_CRUNCHER_NAME_LENGTH, MAX_CRUNCH_REGISTRATIONS_PER_CRUNCHER,
};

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

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct CrunchRegistration {
    pub crunch: Pubkey,
    pub index: u16,
}

#[account]
#[derive(InitSpace)]
pub struct CruncherRegistrations {
    pub bump: u8,
    pub cruncher: Pubkey,
    #[max_len(MAX_CRUNCH_REGISTRATIONS_PER_CRUNCHER)]
    pub registrations: Vec<CrunchRegistration>,
}

#[account]
#[derive(InitSpace)]
pub struct CrunchRegistrationState {
    pub bump: u8,
    pub crunch: Pubkey,
    pub next_index: u16,
}
