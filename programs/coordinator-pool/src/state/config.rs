use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct CoordinatorPoolConfig {
    pub coordinator_pool_data: Pubkey,
    pub reward_program_authority: Pubkey,
    pub proposed_reward_program_authority: Option<Pubkey>,
    pub crnch_mint: Pubkey,
    //this is the yield rate per epoch in frac64 format, for yield rate of 0.01, y = 0.01 * FRAC_64_MULTIPLIER = 10_000_000
    //we keep using the same FRAC_64_MULTIPLIER for consistency, althought it is probably overkill for this use case
    pub y: frac64,
}
