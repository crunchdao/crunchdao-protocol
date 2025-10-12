use crate::state::*;
use anchor_lang::prelude::*;
////////////////////////////////////////////////////////////
/// Set Coordinator Stake Account
///
/// This created the staking account for the coordinator,
/// creates the staking pool for it and makes sure the rights
///  are correcly managed
////////////////////////////////////////////////////////////
#[derive(Accounts)]
pub struct SetCoordinatorStakeAccount<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account()]
    pub staking_account: Account<'info, StakingAccount>,
}

pub fn set_coordinator_stake_account(
    ctx: Context<SetCoordinatorStakeAccount>,
    coordinator_pda: Pubkey,
) -> Result<()> {
    //let signer = &ctx.accounts.signer;
    let staking_account = &mut ctx.accounts.staking_account;

    // TODO: we need to do some checks here. this function should only be called by admin for now
    staking_account.coordinator_key = coordinator_pda;
    Ok(())
}
