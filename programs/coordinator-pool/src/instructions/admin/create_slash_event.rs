use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, TokenAccount};

use crate::errors::CoordinatorPoolError;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::CoordinatorPoolData;
use crate::state::slash::SlashEvent;
use crate::utils::types::frac64;
use crate::{constants::*, utils::get_current_epoch};

#[derive(Accounts)]
#[instruction(coordinator: Pubkey, index: u64)]
pub struct CreateSlashEvent<'info> {
    #[account(
        constraint = reward_program_authority.key() == pool_config.reward_program_authority @ CoordinatorPoolError::RewardProgramAuthorityRequired
    )]
    pub reward_program_authority: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = coordinator_pool_data @ CoordinatorPoolError::InvalidPoolDataAccount,
        constraint = pool_config.slash_custody == slash_custody.key() @ CoordinatorPoolError::InvalidSlashCustody,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    /// The coordinator being slashed
    /// CHECK: Validated against coordinator_pool_data.coordinators array
    pub coordinator: UncheckedAccount<'info>,

    #[account(
        init,
        payer = payer,
        space = 8 + SlashEvent::LEN,
        seeds = [b"slash-event", coordinator.key().as_ref(), index.to_be_bytes().as_ref()],
        bump,
    )]
    pub slash_event: Account<'info, SlashEvent>,

    #[account(
        constraint = slash_custody.mint == pool_config.crnch_mint @ CoordinatorPoolError::InvalidSlashCustody,
    )]
    pub slash_custody: Account<'info, TokenAccount>,

    #[account(
        constraint = crnch_mint.key() == pool_config.crnch_mint @ CoordinatorPoolError::InvalidMint,
    )]
    pub crnch_mint: Account<'info, Mint>,

    #[account(mut)]
    pub payer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn create_slash_event(
    ctx: Context<CreateSlashEvent>,
    coordinator: Pubkey,
    index: u64,
    slash_ratio: frac64,
) -> Result<()> {
    // Validate slash ratio (0-1,000,000 representing 0-100%)
    require!(
        slash_ratio <= 1_000_000,
        CoordinatorPoolError::InvalidSlashRatio
    );

    let mut pool_data = ctx.accounts.coordinator_pool_data.load_mut()?;

    // Find coordinator index and validate it exists
    let coordinator_index = pool_data.get_coordinator_index(&coordinator)?;

    // Validate index matches current counter (sequential creation)
    require_eq!(
        pool_data.num_slash_events[coordinator_index],
        index,
        CoordinatorPoolError::InvalidSlashEventIndex
    );

    // Get current epoch from clock
    let current_epoch = get_current_epoch()?;

    // Initialize the SlashEvent account
    let slash_event = &mut ctx.accounts.slash_event;
    slash_event.epoch = current_epoch;
    slash_event.slash_ratio = slash_ratio;
    slash_event.slash_custody = ctx.accounts.slash_custody.key();

    // Increment the slash event counter for this coordinator
    pool_data.num_slash_events[coordinator_index] = pool_data.num_slash_events[coordinator_index]
        .checked_add(1)
        .ok_or(CoordinatorPoolError::GenericOverflow)?;

    msg!(
        "Created slash event {} for coordinator {} at epoch {} with ratio {}",
        index,
        coordinator,
        current_epoch,
        slash_ratio
    );

    Ok(())
}
