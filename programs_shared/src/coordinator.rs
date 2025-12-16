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
    pub last_crunch: Option<Pubkey>,
    #[max_len(MAX_COORDINATOR_NAME_LENGTH_SHARED)]
    pub name: String,
}

impl Coordinator {
    pub fn is_approved(&self) -> bool {
        return self.state == CoordinatorState::Approved;
    }
}
