use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct EpochClaimRecord {
    pub claimer: Pubkey,
    pub last_epoch: u64,
    pub bump: u8,
}

impl EpochClaimRecord {
    pub fn advance(&mut self, current_epoch: u64) -> Result<()> {
        self.last_epoch = current_epoch;
        Ok(())
    }
}
