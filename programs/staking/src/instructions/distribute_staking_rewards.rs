use anchor_lang::prelude::*;
use crate::state::{payout_checkpoint::PayoutCheckpoint, payout_checkpoint::CheckpointStatus};
use crate::config::StakingConfig;
use crate::staking_pool::StakingPool;

#[derive(Accounts)]
pub struct DistributeStakingRewards<'info> {
    /// The staking admin authority, must match `stakingConfig.staking_admin_authority`
    #[account(signer)]
    pub authority: AccountInfo<'info>,

    #[account(
        mut,
        has_one = staking_admin_authority @ ErrorCode::Unauthorized
    )]
    pub staking_config: Account<'info, StakingConfig>,

    #[account(mut)]
    pub payout_checkpoint: Account<'info, PayoutCheckpoint>,

    #[account(mut)]
    pub staking_pool: Account<'info, StakingPool>,

    /// The token account that holds rewards for distribution (owned by admin)
    #[account(mut)]
    pub rewards_vault: AccountInfo<'info>,

    /// The pool's token account that will receive distributed tokens
    #[account(mut)]
    pub pool_vault: AccountInfo<'info>,

    // Various token programs, system programs, etc...
    #[account(address = spl_token::id())]
    pub token_program: Program<'info, Token>,
}

// The % match is read from `staking_config` and used to compute CRNCH distributed
pub fn distribute_staking_rewards(ctx: Context<DistributeStakingRewards>) -> Result<()> {
    let checkpoint = &mut ctx.accounts.payout_checkpoint;
    let pool = &mut ctx.accounts.staking_pool;
    let staking_config = &ctx.accounts.staking_config;

    // 1) Ensure checkpoint is not processed
    if checkpoint.staking_rewards_processed {
        return Err(ProgramError::Custom(123_456_789)) // or use a proper Anchor error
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

    // 3) Transfer tokens from `rewards_vault` -> `pool_vault`
    //    (Typically use CPI with anchor-spl)
    //    Then update staking_pool's numbers accordingly as needed.

    // 4) Mark checkpoint as processed
    checkpoint.staking_rewards_processed = true;

    // 5) Record event in the stake pool
    pool.payout_events.push(StakingPoolPayoutEvent {
        checkpoint_number: 0, // or actual checkpoint number
        crnch_distributed: crnch_to_distribute as u64,
        crunch_pubkey: ctx.accounts.rewards_vault.key(),
    });

    Ok(())
} 