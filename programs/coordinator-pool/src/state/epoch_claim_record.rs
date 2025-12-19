use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct EpochClaimRecord {
    pub cruncher_index: u32,
    pub cruncher: Pubkey,
    pub epoch: u64,
    pub bump: u8,
}

impl EpochClaimRecord {
    pub fn advance(&mut self, current_epoch: u64) -> Result<()> {
        self.epoch = current_epoch;
        Ok(())
    }
}
