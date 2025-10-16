#![allow(unused_variables)]
#![allow(unused_imports)]

use anchor_lang::prelude::*;

use crate::errors::CoordinatorPoolError;
use crate::utils::clock::get_current_epoch;
use crate::utils::types::{frac64, FRAC_64_MULTIPLIER};
use crate::{
    constants::*,
    state::coordinator_pool::{CoordinatorPoolConfig, CoordinatorPoolData},
    state::delegation_record::DelegationRecord,
};
use anchor_spl::token::{Token, TokenAccount};
use staking::constants::STAKING_ACCOUNT_SEED;
use staking::state::StakingAccount;

#[derive(Accounts)]
pub struct Claim<'info> {
    #[account(mut)]
    pub user_key: Signer<'info>,

    // TODO: This is where we need the Staking Account Positions
    pub stake_account_positions: Account<'info, staking::state::StakingPositions>,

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
            // stake_account_positions.key().as_ref() // TODO: @borisnieuwenhuis here we need to add the stake account positions key
        ],
        bump,
        seeds::program = staking::id(),
    )]
    pub stake_account_custody: Account<'info, TokenAccount>,

    /// CHECK : The coordinator will be checked against data in the coordinator_pool_data
    pub coordinator: AccountInfo<'info>,

    pub coordinator_stake_account_positions: Option<AccountInfo<'info>>,

    #[account(mut,
        seeds = [
            STAKING_ACCOUNT_SEED.as_bytes(),
            user_key.key().as_ref()
        ],
        bump = stake_account.bump,
        has_one = user_key
    )]
    pub stake_account: Account<'info, StakingAccount>,

    #[account(
        mut,
        seeds = [
            staking::constants::DEPOSIT_SEED.as_bytes(), // TODO: Deposit seed correct? I think we need to change this to something matching our staking contracts
            //publisher_stake_account_positions.as_ref().unwrap().key().as_ref() // TODO: @borisnieuwenhuis here we need to add the stake account positions key
        ],
        seeds::program = staking::id(),
        bump,
    )]
    pub coordinator_stake_account_custody: Option<Account<'info, TokenAccount>>,

    #[account(
        init_if_needed,
        payer = user_key,
        space = DelegationRecord::LEN,
        seeds = [
            DELEGATION_RECORD.as_bytes(),
            coordinator.key().as_ref(),
            stake_account.key().as_ref() // TODO: @borisnieuwenhuis here we need to add the stake account positions key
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
    let stake_account_positions = &ctx.accounts.stake_account_positions;
    let pool_reward_custody = &ctx.accounts.pool_reward_custody;
    let stake_account_custody = &ctx.accounts.stake_account_custody;
    let token_program = &ctx.accounts.token_program;
    let coordinator = &ctx.accounts.coordinator;
    let coordinator_stake_account_positions = &ctx.accounts.coordinator_stake_account_positions;
    let coordinator_stake_account_custody = &ctx.accounts.coordinator_stake_account_custody;

    let coordinator_index = coordinator_pool_data.get_coordinator_index(&coordinator.key())?;

    // reward amount in CRNCH with decimals
    let (delegator_reward, coordinator_reward) = coordinator_pool_data.calculate_reward(
        delegation_record.last_epoch,
        &ctx.accounts.stake_account_positions.key(),
        stake_account_positions,
        &coordinator.key(),
        get_current_epoch()?,
    )?;
    coordinator_pool_data.claimable_rewards -= delegator_reward + coordinator_reward;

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

    anchor_spl::token::transfer(transfer_ctx, delegator_reward)?;

    match coordinator_stake_account_positions {
        Some(coordinator_stake_account_positions) => {
            require_eq!(
                coordinator_pool_data.coordinator_stake_accounts[coordinator_index],
                coordinator_stake_account_positions.key(),
                CoordinatorPoolError::CoordinatorStakeAccountMismatch
            );

            let destination = coordinator_stake_account_custody
                .as_ref()
                .ok_or(CoordinatorPoolError::CoordinatorCustodyAccountRequired)?;

            // transfer publisher reward from pool_reward_custody to
            // publisher_stake_account_custody
            let cpi_accounts = anchor_spl::token::Transfer {
                from: pool_reward_custody.to_account_info(),
                to: destination.to_account_info(),
                authority: pool_config.to_account_info(),
            };
            let signer_seeds: &[&[&[u8]]] =
                &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];

            let transfer_ctx = CpiContext::new(token_program.to_account_info(), cpi_accounts)
                .with_signer(signer_seeds);
            anchor_spl::token::transfer(transfer_ctx, coordinator_reward)?;
        }
        None => {
            require_eq!(
                coordinator_pool_data.coordinator_stake_accounts[coordinator_index],
                Pubkey::default(),
                CoordinatorPoolError::CoordinatorStakeAccountMismatch
            );
        }
    }

    delegation_record.advance(get_current_epoch()?)?;
    Ok(delegator_reward)
}
