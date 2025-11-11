#![allow(unused_variables)]
#![allow(unused_imports)]

use anchor_lang::prelude::*;

use crate::errors::CoordinatorPoolError;
use crate::utils::clock::get_current_epoch;
use crate::utils::types::{frac64, FRAC_64_MULTIPLIER};
use crate::{
    constants::*, state::config::CoordinatorPoolConfig,
    state::coordinator_pool::CoordinatorPoolData, state::delegation_record::DelegationRecord,
};
use anchor_spl::token::{Token, TokenAccount};
use staking::constants::STAKING_ACCOUNT_SEED;
use staking::state::{DynamicPositionArray, StakingAccount};

#[derive(Accounts)]
pub struct Claim<'info> {
    /// Pays rent for delegation records; does not need to own the stake account.
    /// This instruction needs to be permissionless so that the pool authority can claim on behalf of any delegator.
    /// Needed to merge positions
    /// CHECK : This AccountInfo is safe because it's a signer
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(mut, owner = staking::id())]
    pub stake_positions: AccountLoader<'info, staking::state::PositionData>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump, has_one = coordinator_pool_data)]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        mut,
        associated_token::mint = pool_config.crnch_mint,
        associated_token::authority = pool_config.key(),
    )]
    pub pool_reward_custody: Account<'info, TokenAccount>,

    #[account(
        mut,
        seeds = [
            staking::constants::DEPOSIT_SEED.as_bytes(),
            stake_account.user_key.as_ref()
        ],
        bump,
        seeds::program = staking::id(),
    )]
    pub stake_account_custody: Account<'info, TokenAccount>,

    /// CHECK : The coordinator will be checked against data in the coordinator_pool_data
    pub coordinator: AccountInfo<'info>,

    #[account(mut,
        seeds = [
            STAKING_ACCOUNT_SEED.as_bytes(),
            stake_account.user_key.as_ref()
        ],
        bump = stake_account.bump,
        seeds::program = staking::id()
    )]
    pub stake_account: Account<'info, StakingAccount>,

    #[account(
        init_if_needed,
        payer = payer,
        space = DelegationRecord::LEN,
        seeds = [
            DELEGATION_RECORD.as_bytes(),
            coordinator.key().as_ref(),
            stake_positions.key().as_ref()
        ],
        bump,
    )]
    pub delegation_record: Account<'info, DelegationRecord>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn claim(ctx: Context<Claim>) -> Result<frac64> {
    let delegation_record = &mut ctx.accounts.delegation_record;
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;
    let pool_config = &ctx.accounts.pool_config;
    let pool_reward_custody = &ctx.accounts.pool_reward_custody;
    let stake_account_custody = &ctx.accounts.stake_account_custody;
    let token_program = &ctx.accounts.token_program;
    let coordinator = &ctx.accounts.coordinator;

    let expected_positions = Pubkey::create_with_seed(
        &ctx.accounts.stake_account.user_key,
        "staking-positions",
        &staking::id(),
    )
    .map_err(|_| error!(CoordinatorPoolError::InvalidStakePositionsAccount))?;
    require_keys_eq!(
        expected_positions,
        ctx.accounts.stake_positions.key(),
        CoordinatorPoolError::InvalidStakePositionsAccount
    );

    let stake_positions = &mut DynamicPositionArray::load_mut(&ctx.accounts.stake_positions)?;

    // reward amount in CRNCH with decimals
    let reward = coordinator_pool_data.calculate_reward(
        delegation_record.last_epoch,
        &ctx.accounts.stake_positions.key(),
        stake_positions,
        &coordinator.key(),
        get_current_epoch()?,
    )?;

    if reward == 0 {
        delegation_record.advance(get_current_epoch()?)?;
        return Ok(0);
    }

    require!(
        coordinator_pool_data.claimable_rewards >= reward,
        CoordinatorPoolError::InsufficientRewards
    );

    coordinator_pool_data.claimable_rewards = coordinator_pool_data
        .claimable_rewards
        .checked_sub(reward)
        .ok_or(CoordinatorPoolError::InsufficientRewards)?;

    delegation_record.advance(get_current_epoch()?)?;

    // transfer delegator reward from pool_reward_custody to stake_account_custody
    let cpi_accounts = anchor_spl::token::Transfer {
        from: pool_reward_custody.to_account_info(),
        to: stake_account_custody.to_account_info(),
        authority: pool_config.to_account_info(),
    };
    let signer_seeds: &[&[&[u8]]] =
        &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];

    let transfer_ctx =
        CpiContext::new(token_program.to_account_info(), cpi_accounts).with_signer(signer_seeds);

    anchor_spl::token::transfer(transfer_ctx, reward)?;
    Ok(reward)
}
