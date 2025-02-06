use anchor_lang::prelude::*;
use crate::state::*;

////////////////////////////////////////////////////////////
/// Advance Staking Pool
/// This is used when a crunch finishes and the rewards are distributed
/// We might need a time delay function here that is TBD
////////////////////////////////////////////////////////////
#[derive(Accounts)]
pub struct AdvanceStakingPool<'info> {
    #[account(mut)]
    pub staking_pool: Account<'info, StakingPool>,
}

pub fn advance_staking_pool(ctx: Context<AdvanceStakingPool>) -> Result<()> {
    let staking_pool = &mut ctx.accounts.staking_pool;
    staking_pool.total_staked += 1;
    Ok(())
}
