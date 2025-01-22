use anchor_lang::prelude::*;

use crate::constants::*;
use crate::state::*;

////////////////////////////////////////////////////////////
/// Create Staking Pool
////////////////////////////////////////////////////////////
#[derive(Accounts)]
#[instruction(coordinator: Pubkey)]
pub struct CreateStakingPool<'info> {
    #[account()]
    pub staking_account: Account<'info, StakingAccount>,

    #[account(
      init,
      payer = signer,
      space = DISCRIMINATOR + StakingPool::INIT_SPACE,
      seeds = [
        STAKING_POOL_SEED.as_bytes(),
        coordinator.key().as_ref()
      ],
      bump
    )]
    pub staking_pool: Account<'info, StakingPool>,

    #[account(mut)]
    pub signer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn create_staking_pool(ctx: Context<CreateStakingPool>, coordinator: Pubkey) -> Result<()> {
    //let staking_account = &mut ctx.accounts.staking_account;
    let staking_pool = &mut ctx.accounts.staking_pool;
    let staking_account = &ctx.accounts.staking_account;

    staking_pool.coordinator = coordinator;
    staking_pool.coordinator_staking_account = staking_account.key();
    staking_pool.bump = ctx.bumps.staking_pool;
    staking_pool.total_staked = 0;
    staking_pool.total_self_staked = 0;
    staking_pool.total_shares = 0;
    msg!(
        "Created a staking pool at {}, for coordinator {}",
        staking_pool.key(),
        coordinator.key(),
    );
    Ok(())
}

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
