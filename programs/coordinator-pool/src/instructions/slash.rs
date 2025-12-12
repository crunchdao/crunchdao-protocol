use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};
use shared::constants::COORDINATOR_SEED_CONSTANT;

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::CoordinatorPoolData;
use crate::state::delegation_record::DelegationRecord;
use crate::state::slash::SlashEvent;
use crate::utils::get_current_epoch;
use shared::coordinator::Coordinator;
use staking::constants::{STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED};
use staking::program::Staking;
use staking::state::StakingConfig;

#[derive(Accounts)]
#[instruction(coordinator: Pubkey, index: u64)]
pub struct Slash<'info> {
    /// CHECK: Can be anyone - permissionless execution
    #[account(mut)]
    pub executor: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = coordinator_pool_data @ CoordinatorPoolError::InvalidPoolDataAccount,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    /// The coordinator wallet being slashed
    /// CHECK: Validated against coordinator_pool_data.coordinators array
    pub coordinator_owner: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [COORDINATOR_SEED_CONSTANT.as_bytes(), coordinator_owner.key().as_ref()],
        bump = coordinator.bump,
        seeds::program = shared::ID,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        seeds = [SLASH_EVENT_SEED.as_bytes(), coordinator.key().as_ref(), index.to_be_bytes().as_ref()],
        bump,
        has_one = coordinator @ CoordinatorPoolError::InvalidCoordinatorInSlashEvent,
    )]
    pub slash_event: Account<'info, SlashEvent>,

    #[account(
        mut,
        seeds = [DELEGATION_RECORD.as_bytes(), coordinator.key().as_ref(), stake_account.key().as_ref()],
        bump,
    )]
    pub delegation_record: Account<'info, DelegationRecord>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = staking_config.bump,
        seeds::program = staking_program.key(),
    )]
    pub staking_config: Account<'info, StakingConfig>,

    /// CHECK: Validated as PDA by seeds
    #[account(
        mut,
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), stake_account_owner.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account: AccountInfo<'info>,

    /// CHECK: Will be validated by staking program
    #[account(mut, owner = staking::id())]
    pub stake_positions: AccountLoader<'info, staking::state::PositionData>,

    /// Owner of the stake account being slashed
    /// CHECK: Derived from stake account PDA
    pub stake_account_owner: UncheckedAccount<'info>,

    /// CHECK: Validated as PDA by staking program
    #[account(
        mut,
        seeds = [staking::constants::DEPOSIT_AUTHORITY_SEED.as_bytes(), stake_account.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub deposit_authority: AccountInfo<'info>,

    /// CHECK: Validated as Token deposit account by staking program
    pub deposit_custody: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = slash_custody.key() == slash_event.slash_custody @ CoordinatorPoolError::InvalidSlashCustody,
    )]
    pub slash_custody: Account<'info, TokenAccount>,

    pub staking_program: Program<'info, Staking>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn slash(ctx: Context<Slash>, index: u64) -> Result<()> {
    let slash_event = &ctx.accounts.slash_event;
    let delegation_record = &mut ctx.accounts.delegation_record;
    let pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;
    let coordinator_owner_key = ctx.accounts.coordinator_owner.key();

    require_keys_eq!(
        ctx.accounts.coordinator.owner,
        coordinator_owner_key,
        CoordinatorPoolError::InvalidCoordinator
    );

    pool_data.get_coordinator_index(&coordinator_owner_key)?;

    let current_epoch = get_current_epoch()?;

    // 1. Validation: delegation record must be up-to-date
    delegation_record.assert_up_to_date(current_epoch)?;

    // 2. Validation: prevent replay attacks
    require!(
        index >= delegation_record.next_slash_event_index,
        CoordinatorPoolError::WrongSlashEventOrder
    );

    // 3. Validation: slash event must not be from future
    require!(
        current_epoch >= slash_event.epoch,
        CoordinatorPoolError::InvalidSlashEventIndex
    );

    // 4. Epoch window check: only slash in same epoch as event creation
    if current_epoch > slash_event.epoch {
        // Slash window has passed, increment index and return (no-op)
        delegation_record.next_slash_event_index = delegation_record
            .next_slash_event_index
            .checked_add(1)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;

        msg!(
            "Slash event {} expired (created in epoch {}, current epoch {})",
            index,
            slash_event.epoch,
            current_epoch
        );
        return Ok(());
    }

    // 5. Sequential processing: must process events in order
    require_eq!(
        delegation_record.next_slash_event_index,
        index,
        CoordinatorPoolError::WrongSlashEventOrder
    );

    // 6. Increment next_slash_event_index
    delegation_record.next_slash_event_index = delegation_record
        .next_slash_event_index
        .checked_add(1)
        .ok_or(CoordinatorPoolError::GenericOverflow)?;

    // 7. CPI to staking program to slash positions
    let cpi_accounts = staking::cpi::accounts::SlashAccount {
        deposit_authority: ctx.accounts.deposit_authority.to_account_info(),
        deposit_custody: ctx.accounts.deposit_custody.to_account_info(),
        pool_authority: ctx.accounts.pool_config.to_account_info(),
        config: ctx.accounts.staking_config.to_account_info(),
        stake_account: ctx.accounts.stake_account.to_account_info(),
        stake_positions: ctx.accounts.stake_positions.to_account_info(),
        slash_custody: ctx.accounts.slash_custody.to_account_info(),
        token_program: ctx.accounts.token_program.to_account_info(),
    };

    let signer_seeds: &[&[&[u8]]] =
        &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];
    let cpi_ctx = CpiContext::new(ctx.accounts.staking_program.to_account_info(), cpi_accounts)
        .with_signer(signer_seeds);

    let (locked_slashed, preunlocking_slashed) =
        staking::cpi::slash_account(cpi_ctx, coordinator_owner_key, slash_event.slash_ratio)?.get();

    msg!(
        "Slashed {} tokens from stake account {} for coordinator {}",
        locked_slashed + preunlocking_slashed,
        ctx.accounts.stake_account.key(),
        &coordinator_owner_key
    );

    // 8. Update pool accounting
    pool_data.apply_slash(
        &coordinator_owner_key,
        &ctx.accounts.stake_account.key(),
        locked_slashed,
        preunlocking_slashed,
        current_epoch,
    )?;

    // Note: Token transfer from stake_account_custody to slash_custody
    // is handled by the staking program's slash_account instruction

    Ok(())
}
