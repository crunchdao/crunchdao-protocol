use anchor_lang::prelude::*;

use crate::state::StakingPool;

////////////////////////////////////////////////////////////
/// Advance Delegation Record
///
/// This is triggered by a delegator of the pool. It claims all rewards
/// from unclaimed distribution from this user
/// Lastly it will set a new crunch index, so we know
/// where to start from next time
////////////////////////////////////////////////////////////
#[derive(Accounts)]
pub struct AdvanceClaimRecord<'info> {
    #[account(mut)]
    pub staking_pool: Account<'info, StakingPool>,
}

pub fn advance_claim_record(_ctx: Context<AdvanceClaimRecord>) -> Result<()> {
    // Claim crunch rewards and add them to your token account

    // update your claim record
    Ok(())
}
