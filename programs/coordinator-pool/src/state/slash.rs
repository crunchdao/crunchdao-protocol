use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct SlashEvent {
    pub epoch: u64,
    pub slash_ratio: u64,
    pub delegate_slash_ratio: u64,
    pub slash_custody: Pubkey,
    pub coordinator: Pubkey,
}
