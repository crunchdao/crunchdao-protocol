use anchor_lang::prelude::*;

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
    #[max_len(32)]
    pub name: String,
}
