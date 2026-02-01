use crate::constants::{
    ANCHOR_DISCRIMINATOR, CRUNCH_MODEL_POOL_SEED, CRUNCH_MODEL_POOL_SHARD_SEED,
};
use crate::errors::CoordinatorPoolError;
use crate::state::{CrunchModelPool, CrunchModelShard};
use crate::utils::utils::require_crunch_from_coordinator;
use anchor_lang::prelude::*;
use shared::constants::COORDINATOR_SEED_CONSTANT;
use shared::coordinator::{Coordinator, CoordinatorState};
use staking::utils::get_current_epoch;

#[derive(Accounts)]
pub struct InitializeCrunchModelPool<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        mut,
        seeds = [COORDINATOR_SEED_CONSTANT.as_bytes(), payer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ CoordinatorPoolError::OnlyApprovedCoordinatorsAllowed,
        seeds::program = shared::ID,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        init,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + CrunchModelPool::INIT_SPACE,
        seeds = [CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.key().as_ref()],
        bump
    )]
    pub crunch_model_pool: Account<'info, CrunchModelPool>,

    #[account(
        init,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + CrunchModelShard::INIT_SPACE,
        seeds = [
            CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
            crunch_model_pool.key().as_ref(),
            &0u8.to_le_bytes()
        ],
        bump
    )]
    pub first_shard: Account<'info, CrunchModelShard>,

    /// CHECK: The crunch this pool belongs to
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

pub fn initialize_crunch_model_pool(
    ctx: Context<InitializeCrunchModelPool>,
    staking_threshold: u64,
    c_fac: u64,
    mm_fac: u64,
) -> Result<()> {
    let payer = &ctx.accounts.payer;
    let crunch = &ctx.accounts.crunch;

    require_crunch_from_coordinator(crunch, &payer.key).unwrap();

    let crunch_model_pool = &mut ctx.accounts.crunch_model_pool;
    let first_shard = &mut ctx.accounts.first_shard;

    // Initialize one epoch behind so the pool must advance before staking,
    // mirroring CoordinatorPool behavior.
    crunch_model_pool.last_updated_epoch = get_current_epoch()? - 1;
    crunch_model_pool.crunch = ctx.accounts.crunch.key();
    crunch_model_pool.staking_threshold = staking_threshold;
    crunch_model_pool.c_fac = c_fac;
    crunch_model_pool.mm_fac = mm_fac;
    crunch_model_pool.num_models = 0;
    crunch_model_pool.total_stake = 0;
    crunch_model_pool.delta_stake = 0;
    crunch_model_pool.bump = ctx.bumps.crunch_model_pool;

    first_shard.pool = crunch_model_pool.key();
    first_shard.shard_index = 0;
    first_shard.bump = ctx.bumps.first_shard;
    first_shard.models = Vec::new();

    msg!(
        "Initialized pool header for crunch: {}",
        crunch_model_pool.crunch
    );
    msg!("Initialized first shard (index 0)");

    Ok(())
}
