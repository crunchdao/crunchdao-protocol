use anchor_lang::prelude::*;
use shared::constants::CRUNCHER_SEED_CONSTANT;
use shared::cruncher::Cruncher;
use shared::model::Model;
use staking::state::StakingConfig;
use staking::utils::get_current_epoch;

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::{CrunchModelPool, CrunchModelRewardsClaimRecord, CrunchModelShard};
use staking::constants::{STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED};
use staking::program::Staking;

#[derive(Accounts)]
#[instruction(model_shard_index: u8)]
pub struct StakeOnModel<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    /// CHECK: The crunch this pool belongs to
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account(
        seeds = [CRUNCHER_SEED_CONSTANT.as_bytes(), signer.key().as_ref()],
        bump,
        seeds::program = shared::ID,
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account()]
    pub model: Account<'info, Model>,

    #[account(
        mut,
        seeds = [CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_model_pool.bump,
    )]
    pub crunch_model_pool: Account<'info, CrunchModelPool>,

    #[account(
        mut,
        seeds = [
            CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
            crunch_model_pool.key().as_ref(),
            &model_shard_index.to_le_bytes()
        ],
        bump = crunch_model_shard.bump
    )]
    pub crunch_model_shard: Account<'info, CrunchModelShard>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = config_account.bump,
        seeds::program = staking_program.key(),
    )]
    pub config_account: Account<'info, StakingConfig>,

    #[account(
        init_if_needed,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + CrunchModelRewardsClaimRecord::INIT_SPACE,
        seeds = [CRUNCH_MODEL_CLAIM_RECORD_SEED.as_bytes(), crunch.key().as_ref(), cruncher.key().as_ref()],
        bump
    )]
    pub model_rewards_claim_record: Account<'info, CrunchModelRewardsClaimRecord>,

    /// CHECK : This AccountInfo is safe because it will checked in staking program
    #[account(mut)]
    pub stake_positions: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        mut,
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), signer.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it will checked in staking program
    #[account(
        seeds = [staking::constants::DEPOSIT_SEED.as_bytes(), signer.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account_custody: AccountInfo<'info>,

    pub staking_program: Program<'info, Staking>,
    pub system_program: Program<'info, System>,
}

pub fn stake_on_model(
    ctx: Context<StakeOnModel>,
    _model_shard_index: u8,
    amount: u64,
) -> Result<()> {
    let signer = ctx.accounts.signer.clone();
    let crunch_model_pool = &mut ctx.accounts.crunch_model_pool;
    let crunch_model_shard = &mut ctx.accounts.crunch_model_shard;
    let model = &mut ctx.accounts.model;
    let model_rewards_claim_record = &mut ctx.accounts.model_rewards_claim_record;

    let cruncher_address = Pubkey::find_program_address(
        &[CRUNCHER_SEED_CONSTANT.as_bytes(), signer.key().as_ref()],
        &shared::ID,
    )
    .0;
    require_eq!(
        model.owner,
        cruncher_address,
        CoordinatorPoolError::NotModelOwner
    );

    crunch_model_pool.add_model_stake(
        crunch_model_shard,
        &model.key(),
        amount,
        get_current_epoch()?,
    )?;

    if model_rewards_claim_record.last_epoch == 0 {
        model_rewards_claim_record.last_epoch = get_current_epoch()?;
        model_rewards_claim_record.cruncher_wallet = signer.key();
        model_rewards_claim_record.bump = ctx.bumps.model_rewards_claim_record;
    }

    let pool_config = &ctx.accounts.pool_config;
    let config_account = ctx.accounts.config_account.to_account_info();
    let staking_program = &ctx.accounts.staking_program;
    let stake_positions = ctx.accounts.stake_positions.clone();
    let stake_account = ctx.accounts.stake_account.clone();
    let stake_account_custody = ctx.accounts.stake_account_custody.clone();
    let system_program = ctx.accounts.system_program.to_account_info();

    let target_with_parameters = staking::state::TargetWithParameters::CrunchModel {
        crunch: crunch_model_pool.crunch,
        model: model.key(),
    };

    // Create staking position using CPI here
    let cpi_accounts = staking::cpi::accounts::CreatePosition {
        user_key: signer.to_account_info(),
        config: config_account,
        stake_account: stake_account,
        stake_account_custody: stake_account_custody,
        stake_positions: stake_positions,
        target_account: None,
        pool_authority: Some(pool_config.to_account_info()),
        system_program,
    };

    let signer_seeds: &[&[&[u8]]] =
        &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];
    let cpi_ctx =
        CpiContext::new(staking_program.to_account_info(), cpi_accounts).with_signer(signer_seeds);

    staking::cpi::create_position(cpi_ctx, target_with_parameters, amount)?;

    Ok(())
}
