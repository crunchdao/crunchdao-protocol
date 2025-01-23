use anchor_lang::prelude::*;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum CrunchState {
    Created,
    Started,
    Ended,
    LeaderboardUploaded,
    Distributed
}

#[account]
#[derive(InitSpace)]
pub struct Crunch {
    pub owner: Pubkey,
    pub bump: u8,
    pub reward_vault_authority_bump: u8,
    pub reward_vault: Pubkey,
    pub reward_vault_bump: u8,
    #[max_len(45)]
    pub coordinator_node_ip: String, // using type safe didn't work, we need to validate the ip address when we store
    #[max_len(32)]
    pub slug: String,
    #[max_len(32)]
    pub name: String,
    #[max_len(64)]
    pub description: String,
    pub current_main: Pubkey,
    pub state: CrunchState,
    #[max_len(100)]
    pub crunchers: Vec<Pubkey>
}
