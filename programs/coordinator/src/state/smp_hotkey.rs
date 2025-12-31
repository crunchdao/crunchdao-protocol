use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct SmpHotkey {
    pub owner: Pubkey,
    pub hotkey: Pubkey,
}

impl SmpHotkey {
    pub fn rotate_key(&mut self) {
        self.hotkey = Pubkey::new_unique();
    }
}
