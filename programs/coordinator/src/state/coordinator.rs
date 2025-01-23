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
    pub authority: Pubkey,
    pub leaderboard_authority: Pubkey, // reference to the leaderboard pubkey, privatekey is stored on the server
    pub bump: u8,
    #[max_len(32)]
    pub slug: String,
    #[max_len(32)]
    pub name: String,
    #[max_len(64)]
    pub description: String,
}
