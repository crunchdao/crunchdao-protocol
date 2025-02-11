use anchor_lang::prelude::*;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone)]
pub struct LeaderboardEntry {
    pub cruncher: Pubkey,
    pub position: u8,
    pub points: u16, //max 65535
    pub reward: u16,
    pub paidout: bool,
    #[max_len(64)]
    pub model: String,
}

#[account]
#[derive(InitSpace)]
pub struct Leaderboard {
    pub bump: u8,
    pub total_rewards: u32,       // Total reward pool
    pub distributed_rewards: u32, // Tracks rewards already paid out
    #[max_len(75)]
    pub entries: Vec<LeaderboardEntry>, // Entire leaderboard
    
}
