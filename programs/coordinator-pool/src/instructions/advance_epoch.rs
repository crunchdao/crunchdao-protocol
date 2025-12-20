use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::{AdvanceEpochParams, CoordinatorPoolData};
use crate::state::emission_checkpoint::EmissionCheckpointsBuffer;
use crate::state::season::Seasons;
use crate::utils::clock::get_current_epoch;
use anchor_spl::token::TokenAccount;

// force again

#[derive(Accounts)]
pub struct AdvanceEpoch<'info> {
    pub signer: Signer<'info>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(mut)]
    pub emission_checkpoints_buffer: AccountLoader<'info, EmissionCheckpointsBuffer>,

    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump, has_one = coordinator_pool_data, has_one = emission_checkpoints_buffer)]
    pub coordinator_pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        seeds = [SEASONS_SEED.as_bytes()],
        bump = seasons.bump
    )]
    pub seasons: Account<'info, Seasons>,

    #[account(
        mut,
        associated_token::mint = coordinator_pool_config.crnch_mint,
        associated_token::authority = coordinator_pool_config.key(),
    )]
    pub coordinator_pool_reward_custody: Account<'info, TokenAccount>,
}

pub fn advance_epoch(ctx: Context<AdvanceEpoch>, epochs_to_process: u64) -> Result<()> {
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;
    let emission_checkpoints_buffer = &mut ctx.accounts.emission_checkpoints_buffer.load_mut()?;

    let seasons = &mut ctx.accounts.seasons;
    let pool_config = &ctx.accounts.coordinator_pool_config;
    let current_epoch = get_current_epoch()?;

    let epochs_to_process = epochs_to_process.max(1);

    let mut epochs_processed = 0;
    for _ in 0..epochs_to_process {
        if coordinator_pool_data.last_updated_epoch >= current_epoch {
            break;
        }

        let processing_epoch = coordinator_pool_data.last_updated_epoch + 1;
        let active_season = seasons.get_active_season(processing_epoch).cloned();

        let advance_params = AdvanceEpochParams {
            current_epoch,
            season: active_season,
            max_effective_stake: pool_config.coordinator_max_effective_stake,
            base_emission: pool_config.base_emission,
            coordinator_fund_pct: pool_config.coordinator_fund_pct,
            staker_fund_pct: pool_config.staker_fund_pct,
            coordinator_min_activation_selfstake: pool_config.coordinator_min_activation_selfstake,
            coordinator_min_active_stake: pool_config.coordinator_min_active_stake,
            emission_checkpoints_buffer,
        };
        coordinator_pool_data.advance(advance_params)?;
        epochs_processed += 1;
    }

    require!(
        epochs_processed > 0,
        CoordinatorPoolError::PoolDataAlreadyUpToDate
    );

    Ok(())
}
