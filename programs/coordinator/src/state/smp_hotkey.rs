use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct SmpHotkey {
    pub owner: Pubkey,
    pub hotkey: Pubkey,
}
