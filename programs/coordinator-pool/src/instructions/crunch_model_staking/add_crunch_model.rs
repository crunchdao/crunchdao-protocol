use crate::constants::{
    ANCHOR_DISCRIMINATOR, CRUNCH_MODEL_POOL_SEED, CRUNCH_MODEL_POOL_SHARD_SEED,
};
use crate::errors::CoordinatorPoolError;
use crate::state::{get_shard_index, CrunchModelPool, CrunchModelShard, MODELS_PER_SHARD};
use crate::utils::utils::require_crunch_from_coordinator;
use anchor_lang::prelude::*;
use shared::checkpoint::CheckpointClaimRecord;
use shared::constants::{CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, COORDINATOR_SEED_CONSTANT};
use shared::coordinator::{Coordinator, CoordinatorState};
use shared::crunch_models::CrunchModels;
use shared::model::Model;

#[derive(Accounts)]
#[instruction(model_shard_index: u8)]
pub struct AddCrunchModel<'info> {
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

    /// CHECK: The crunch this pool belongs to
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account()]
    pub crunch_models: Account<'info, CrunchModels>,

    #[account()]
    pub model: Account<'info, Model>,

    #[account(
        seeds = [CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT.as_bytes(), crunch.key().as_ref(), model.owner.key().as_ref()],
        bump,
        seeds::program = shared::ID,
    )]
    pub payout_claim_record: Account<'info, CheckpointClaimRecord>,

    #[account(
        mut,
        seeds = [CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_model_pool.bump,
    )]
    pub crunch_model_pool: Account<'info, CrunchModelPool>,

    #[account(
        init_if_needed,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + CrunchModelShard::INIT_SPACE,
        seeds = [
            CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
            crunch_model_pool.key().as_ref(),
            &model_shard_index.to_le_bytes()
        ],
        bump
    )]
    pub current_shard: Account<'info, CrunchModelShard>,

    pub system_program: Program<'info, System>,
}

pub fn add_crunch_model(ctx: Context<AddCrunchModel>, model_shard_index: u8) -> Result<()> {
    let crunch_model_pool = &mut ctx.accounts.crunch_model_pool;
    let crunch_models = &ctx.accounts.crunch_models;
    let model = &ctx.accounts.model;
    let payout_claim_record = &ctx.accounts.payout_claim_record;

    let payer = &ctx.accounts.payer;
    let crunch = &ctx.accounts.crunch;
    require_crunch_from_coordinator(crunch, &payer.key).unwrap();

    require_eq!(
        crunch_models.crunch_id,
        crunch.key(),
        CoordinatorPoolError::InvalidCrunchModels
    );

    let model_exists = crunch_models
        .models
        .iter()
        .any(|active_model| active_model.model_key == model.key());
    require!(model_exists, CoordinatorPoolError::ModelNotFoundInCrunch);

    let expected_shard_index = get_shard_index(crunch_model_pool.num_models);
    require_eq!(
        expected_shard_index,
        model_shard_index,
        CoordinatorPoolError::WrongShardIndex
    );

    let expected_shard_key = Pubkey::find_program_address(
        &[
            CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
            crunch_model_pool.key().as_ref(),
            &expected_shard_index.to_le_bytes(),
        ],
        ctx.program_id,
    )
    .0;

    require_keys_eq!(
        ctx.accounts.current_shard.key(),
        expected_shard_key,
        CoordinatorPoolError::WrongShardAddress
    );

    let shard = &mut ctx.accounts.current_shard;

    require!(
        shard.models.len() < MODELS_PER_SHARD as usize,
        CoordinatorPoolError::ShardFull
    );

    if shard.pool == Pubkey::default() {
        shard.pool = crunch_model_pool.key();
        shard.shard_index = expected_shard_index;
        shard.bump = ctx.bumps.current_shard;
    }

    shard.models.push(crate::state::CrunchModelDelegationState {
        cruncher_index: payout_claim_record.cruncher_index,
        model: model.key(),
        total_stake: 0,
        delta_stake: 0,
    });

    crunch_model_pool.num_models += 1;

    msg!(
        "Added model {} to shard {} (total models: {})",
        model.key(),
        shard.shard_index,
        crunch_model_pool.num_models
    );

    Ok(())
}
