use anchor_lang::prelude::*;
use shared::constants::COORDINATOR_SEED_CONSTANT;
use shared::coordinator::{Coordinator, CoordinatorState};

use crate::constants::CRUNCH_MODEL_POOL_SEED;
use crate::errors::CoordinatorPoolError;
use crate::state::CrunchModelPool;
use crate::utils::utils::require_crunch_from_coordinator;

#[derive(Accounts)]
pub struct UpdateCrunchModelPool<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED_CONSTANT.as_bytes(), payer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ CoordinatorPoolError::OnlyApprovedCoordinatorsAllowed,
        seeds::program = shared::ID,
    )]
    pub coordinator: Account<'info, Coordinator>,

    /// CHECK: Validated by require_crunch_from_coordinator
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_model_pool.bump,
    )]
    pub crunch_model_pool: Account<'info, CrunchModelPool>,
}

pub fn update_staking_threshold(
    ctx: Context<UpdateCrunchModelPool>,
    staking_threshold: u64,
) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.payer.key())?;

    let crunch_model_pool = &mut ctx.accounts.crunch_model_pool;
    let old_value = crunch_model_pool.staking_threshold;
    crunch_model_pool.staking_threshold = staking_threshold;

    msg!(
        "Updated staking_threshold from {} to {}",
        old_value,
        staking_threshold
    );

    Ok(())
}

pub fn update_c_fac(ctx: Context<UpdateCrunchModelPool>, c_fac: u64) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.payer.key())?;

    let crunch_model_pool = &mut ctx.accounts.crunch_model_pool;
    let old_value = crunch_model_pool.c_fac;
    crunch_model_pool.c_fac = c_fac;

    msg!("Updated c_fac from {} to {}", old_value, c_fac);

    Ok(())
}

pub fn update_mm_fac(ctx: Context<UpdateCrunchModelPool>, mm_fac: u64) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.payer.key())?;

    let crunch_model_pool = &mut ctx.accounts.crunch_model_pool;
    let old_value = crunch_model_pool.mm_fac;
    crunch_model_pool.mm_fac = mm_fac;

    msg!("Updated mm_fac from {} to {}", old_value, mm_fac);

    Ok(())
}
