use std::convert::TryFrom;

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
      seeds = [STAKING_POOL_SEED.as_bytes(), coordinator.as_ref()],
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

pub fn create_staking_pool_payout(ctx: Context<StakingPoolPayoutContext>) -> Result<()> {
    let checkpoint = &mut ctx.accounts.payout_checkpoint;
    let pool = &mut ctx.accounts.staking_pool;
    let staking_config = &ctx.accounts.config;
    let staking_pool_payout = &mut ctx.accounts.staking_pool_payout;
    let bumps = ctx.bumps;

    require_keys_eq!(pool.coordinator, checkpoint.coordinator, ErrorCode::CheckpointCoordinatorMismatch);
    //TODO should also check if the coordinator program is the owner of the checkpoint account
    
    //check if the checkpoint has already been paid out
    for paidout in pool.checkpoints_paidout.iter() {
        if paidout.checkpoint_index == checkpoint.index && paidout.crunch == checkpoint.crunch {
            return Err(ErrorCode::CheckpointAlreadyPaidOut.into());
        }
    }

    //we also need to check if the coordinator of the checkpoint  is the one that this pool is for

    let total_checkpoint_payout = checkpoint.prizes.iter().try_fold(0u64, |acc, prize| {
        acc.checked_add(prize.prize).ok_or(ErrorCode::GenericOverflow)
    })?;

    // SECURITY VULNERABILITY - CRITICAL: Panic-Based Error Handling
    // ATTACK VECTOR: The .unwrap() call can panic if multiplication overflows,
    // causing the entire program to crash and potentially lock funds.
    // REMEDY: Replace .unwrap() with proper error handling:
    // Use .ok_or(ErrorCode::ArithmeticOverflow)? instead of .unwrap()
    
    // 2) Compute CRNCH to distribute
    let reward_percent = staking_config.match_percentage as u128; // e.g. 20 => 20%
    let crnch_to_distribute = (total_checkpoint_payout as u128)
        .checked_mul(reward_percent)
        .ok_or(ErrorCode::GenericOverflow)?
        .checked_div(100u128)
        .ok_or(ErrorCode::GenericOverflow)?;

    let total_shares = pool
        .positions
        .iter()
        .try_fold(0u64, |acc, position| acc.checked_add(position.shares).ok_or(ErrorCode::GenericOverflow))?;

    require!(total_shares > 0, ErrorCode::NoStakersInPool);

    let mut rewards: Vec<StakingReward> = Vec::with_capacity(pool.positions.len());
    let mut distributed_sum: u128 = 0;

    for (index, position) in pool.positions.iter().enumerate() {
        let numerator = (crnch_to_distribute)
            .checked_mul(position.shares as u128)
            .ok_or(ErrorCode::GenericOverflow)?;
        let mut user_reward = numerator
            .checked_div(total_shares as u128)
            .ok_or(ErrorCode::GenericOverflow)?;

        if index == pool.positions.len() - 1 {
            // Ensure we distribute the exact amount by assigning the remainder to the last staker.
            user_reward = crnch_to_distribute
                .checked_sub(distributed_sum)
                .ok_or(ErrorCode::GenericOverflow)?;
        } else {
            distributed_sum = distributed_sum
                .checked_add(user_reward)
                .ok_or(ErrorCode::GenericOverflow)?;
        }

        let user_reward_u64 = u64::try_from(user_reward).map_err(|_| ErrorCode::GenericOverflow)?;

        rewards.push(StakingReward {
            staker: position.staking_account_key,
            prize: user_reward_u64,
            claimed: false,
        });
    }

    let crnch_to_distribute_u64 = u64::try_from(crnch_to_distribute).map_err(|_| ErrorCode::GenericOverflow)?;

    // 5) Record event in the stake pool
    pool.checkpoints_paidout.push(CheckpointsPaidOut {
        checkpoint_index: checkpoint.index, // or actual checkpoint number
        crunch: checkpoint.crunch,
    });

    pool.staking_payout_number = pool
        .staking_payout_number
        .checked_add(1)
        .ok_or(ErrorCode::GenericOverflow)?;

    staking_pool_payout.crunch = checkpoint.crunch;
    staking_pool_payout.checkpoint_index = checkpoint.index;
    staking_pool_payout.total_crnch_distributed = crnch_to_distribute_u64;
    staking_pool_payout.total_crnch_staked = pool.total_staked;
    staking_pool_payout.rewards = rewards;
    staking_pool_payout.bump = bumps.staking_pool_payout;

    Ok(())
}
