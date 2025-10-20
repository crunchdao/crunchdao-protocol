use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct StakingAccount {
    pub authority_bump: u8, // TODO: naming inconcise
    pub user_key: Pubkey,
    pub coordinator_key: Pubkey,
    pub voter_bump: u8,
    pub bump: u8,
    //this is the next index in the staking DynamicPositionArray positions array
    // this is used to track how many positions are currently in use and where the next position should be added
    // You read next_index, pass it into reserve_new_index/make_none/etc., then persist the updated value back to the metadata account before returning.
    // all writers need both.
    pub next_index: u8,
}
