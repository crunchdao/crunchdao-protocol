use anchor_lang::prelude::*;

use crate::constants::MAX_COORDINATOR_NAME_LENGTH_SHARED;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, PartialEq)]
pub enum CoordinatorState {
    Pending,
    Approved,
    Rejected,
}

#[account]
#[derive(InitSpace)]
pub struct Coordinator {
    pub state: CoordinatorState,
    pub owner: Pubkey,
    pub bump: u8,
    #[max_len(MAX_COORDINATOR_NAME_LENGTH_SHARED)]
    pub name: String,
}

#[account]
#[derive(InitSpace)]
pub struct CoordinatorCrunches {
    pub coordinator: Pubkey,
    pub bump: u8,
    #[max_len(100)]
    pub crunches: Vec<Pubkey>,
}
