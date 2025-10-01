use anchor_lang::prelude::*;

use crate::constants::{ANCHOR_DISCRIMINATOR, STAKING_POOL_SEED, STAKING_POOL_PAYOUT_SEED, STAKING_CONFIG_SEED};
use crate::state::{StakingAccount, StakingPool, StakingPoolPayout, StakingReward, StakingConfig, CheckpointsPaidOut};
use crate::errors::ErrorCode;

use shared::checkpoint::Checkpoint;

#[derive(Accounts)]
#[instruction(coordinator: Pubkey)]
pub struct StakingPoolPayoutContext<'info> {
    //I assume for now the the signer is the coordinator
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account()]
    pub staking_account: Account<'info, StakingAccount>,

    #[account(mut)]
    pub payout_checkpoint: Account<'info, Checkpoint>,

    #[account(
      seeds = [STAKING_POOL_SEED.as_bytes(), coordinator.key().as_ref()],
      bump
    )]
    pub staking_pool: Account<'info, StakingPool>,

    #[account(
        mut, 
        seeds = [STAKING_CONFIG_SEED.as_bytes()], 
        bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,

    #[account(
        init, 
        payer = signer, 
        space = ANCHOR_DISCRIMINATOR + StakingPoolPayout::INIT_SPACE,
        seeds = [STAKING_POOL_PAYOUT_SEED.as_bytes(), staking_pool.key().as_ref(), &(staking_pool.staking_payout_number + 1).to_le_bytes()],
        bump
    )]
    pub staking_pool_payout: Account<'info, StakingPoolPayout>,

    pub system_program: Program<'info, System>,
}

pub fn create_staking_pool_payout(ctx: Context<StakingPoolPayoutContext>, coordinator: Pubkey) -> Result<()> {
    let checkpoint = &mut ctx.accounts.payout_checkpoint;
    let pool = &mut ctx.accounts.staking_pool;
    let staking_config = &ctx.accounts.config;
    let staking_pool_payout = &mut ctx.accounts.staking_pool_payout;

    //check if the checkpoint has already been paid out
    for paidout in pool.checkpoints_paidout.iter() {
        if paidout.checkpoint_index == checkpoint.index && paidout.crunch == checkpoint.crunch {
            return Err(ErrorCode::CheckpointAlreadyPaidOut.into());
        }
    }

    // (Assume you've already computed total prizes in the checkpoint)
    let total_checkpoint_payout = checkpoint.prizes.iter().map(|p| p.prize).sum::<u64>();

    // SECURITY VULNERABILITY - CRITICAL: Panic-Based Error Handling
    // ATTACK VECTOR: The .unwrap() call can panic if multiplication overflows,
    // causing the entire program to crash and potentially lock funds.
    // REMEDY: Replace .unwrap() with proper error handling:
    // Use .ok_or(ErrorCode::ArithmeticOverflow)? instead of .unwrap()
    
    // 2) Compute CRNCH to distribute
    let reward_percent = staking_config.match_percentage; // e.g. 20 => 20%
    let crnch_to_distribute = (total_checkpoint_payout as u128)
        .checked_mul(reward_percent as u128)
        .unwrap()
        / 100u128;

    //go over the positions and create a reward per position
    let mut total_shares: u64 = 0;
    let mut rewards: Vec<StakingReward> = vec![];
    for position in pool.positions.iter() {
        total_shares = total_shares.checked_add(position.shares).ok_or(ErrorCode::GenericOverflow)?;
    }
    for position in pool.positions.iter() {
        let user_reward = (crnch_to_distribute as u64)
            .checked_mul(position.shares).ok_or(ErrorCode::GenericOverflow)?
            .checked_div(total_shares).ok_or(ErrorCode::GenericOverflow)?;

        rewards.push(StakingReward {
            staker: position.staking_account_key,
            prize: user_reward,
            claimed: false,
        });
    }

    // 5) Record event in the stake pool
    pool.checkpoints_paidout.push(CheckpointsPaidOut {
        checkpoint_index: checkpoint.index, // or actual checkpoint number
        crunch: checkpoint.crunch,
    });

    Ok(())
}
