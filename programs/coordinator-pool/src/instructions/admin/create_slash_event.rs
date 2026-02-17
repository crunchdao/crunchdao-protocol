use anchor_lang::prelude::*;
use anchor_spl::token::TokenAccount;
use shared::constants::ANCHOR_DISCRIMINATOR_CONSTANT;

use crate::constants::{COORDINATOR_POOL_CONFIG, SLASH_EVENT_SEED};
use crate::errors::CoordinatorPoolError;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::CoordinatorPoolData;
use crate::state::slash::SlashEvent;
use crate::utils::get_current_epoch;
use crate::utils::types::frac64;

#[derive(Accounts)]
#[instruction(index: u64)]
pub struct CreateSlashEvent<'info> {
    #[account(
        mut,
        constraint = reward_program_authority.key() == pool_config.reward_program_authority @ CoordinatorPoolError::RewardProgramAuthorityRequired
    )]
    pub reward_program_authority: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = reward_program_authority @ CoordinatorPoolError::InvalidRewardProgramAuthority,
        has_one = coordinator_pool_data @ CoordinatorPoolError::InvalidPoolDataAccount,
        has_one = slash_custody @ CoordinatorPoolError::InvalidSlashCustodyAccount,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    /// CHECK : The coordinator will be checked against data in the pool_data
    pub coordinator: AccountInfo<'info>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(
        init,
        payer = reward_program_authority,
        space = ANCHOR_DISCRIMINATOR_CONSTANT + SlashEvent::INIT_SPACE,
        seeds = [SLASH_EVENT_SEED.as_bytes(), coordinator.key().as_ref(), index.to_be_bytes().as_ref()],
        bump,
    )]
    pub slash_event: Account<'info, SlashEvent>,

    #[account( mut,
        token::mint = pool_config.crnch_mint,
    )]
    pub slash_custody: Account<'info, TokenAccount>,

    pub system_program: Program<'info, System>,
}

pub fn create_slash_event(
    ctx: Context<CreateSlashEvent>,
    index: u64,
    slash_ratio: frac64,
    delegate_slash_ratio: frac64,
) -> Result<()> {
    require!(
        slash_ratio <= 1_000_000,
        CoordinatorPoolError::InvalidSlashRatio
    );
    require!(
        delegate_slash_ratio <= 1_000_000,
        CoordinatorPoolError::InvalidSlashRatio
    );

    // Enforce protocol-level delegator slash cap to protect passive delegators
    require!(
        delegate_slash_ratio <= ctx.accounts.pool_config.max_delegator_slash_ratio,
        CoordinatorPoolError::DelegatorSlashRatioExceedsProtocolMax
    );

    let mut pool_data = ctx.accounts.coordinator_pool_data.load_mut()?;

    let coordinator_index = pool_data.get_coordinator_index(&ctx.accounts.coordinator.key())?;

    require_eq!(
        pool_data.num_slash_events[coordinator_index],
        index,
        CoordinatorPoolError::InvalidSlashEventIndex
    );

    let current_epoch = get_current_epoch()?;

    let slash_event = &mut ctx.accounts.slash_event;
    slash_event.epoch = current_epoch;
    slash_event.slash_ratio = slash_ratio;
    slash_event.delegate_slash_ratio = delegate_slash_ratio;
    slash_event.coordinator = ctx.accounts.coordinator.key();
    slash_event.slash_custody = ctx.accounts.slash_custody.key();

    pool_data.num_slash_events[coordinator_index] = pool_data.num_slash_events[coordinator_index]
        .checked_add(1)
        .ok_or(CoordinatorPoolError::GenericOverflow)?;

    msg!(
        "Created slash event {} for coordinator {} at epoch {} with ratio {}",
        index,
        ctx.accounts.coordinator.key(),
        current_epoch,
        slash_ratio
    );

    Ok(())
}
