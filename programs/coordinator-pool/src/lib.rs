pub mod constants;
pub mod errors;
pub mod instructions;
pub mod state;
pub mod utils;

use anchor_lang::prelude::*;
use instructions::*;
use utils::types::frac64;

pub use utils::*;

declare_id!("EPub1ykNBPdYLSDfb8RV6iZ8EYFMvVs5fBvaWiCgdRnS");

#[program]
pub mod coordinator_pool {
    use super::*;

    pub fn initialize_pool(
        ctx: Context<InitializePool>,
        reward_program_authority: Pubkey,
        y: frac64,
    ) -> Result<()> {
        instructions::admin::initialize_pool::initialize_pool(ctx, reward_program_authority, y)
    }

    pub fn add_coordinator(
        ctx: Context<AddCoordinatorToPoolData>,
        coordinator: Pubkey,
    ) -> Result<()> {
        instructions::admin::add_coordinator_to_pool_data::add_coordinator_to_pool_data(
            ctx,
            coordinator,
        )
    }

    pub fn update_coordinator_pool_account(
        ctx: Context<UpdateCoordinatorPoolAccount>,
    ) -> Result<()> {
        instructions::admin::update_config::update_coordinator_pool_account(ctx)
    }

    pub fn setup_coordinator_staking_pool_account(
        ctx: Context<SetupCoordinatorStakingPoolAccount>,
    ) -> Result<()> {
        instructions::setup_coordinator_staking_pool::setup_coordinator_staking_pool_account(ctx)
    }

    pub fn delegate(ctx: Context<Delegate>, amount: u64) -> Result<()> {
        instructions::delegate::delegate(ctx, amount)
    }

    pub fn undelegate(ctx: Context<Undelegate>, position_index: u8, amount: u64) -> Result<()> {
        instructions::undelegate::undelegate(ctx, position_index, amount)
    }

    pub fn claim(ctx: Context<Claim>) -> Result<frac64> {
        instructions::claim::claim(ctx)
    }

    pub fn advance_epoch(ctx: Context<AdvanceEpoch>) -> Result<()> {
        instructions::advance_epoch::advance_epoch(ctx)
    }

    pub fn initialise_seasons(ctx: Context<InitialiseSeasons>) -> Result<()> {
        instructions::seasons::initialise_seasons::initialise_seasons(ctx)
    }

    pub fn create_season(
        ctx: Context<CreateSeason>,
        start_epoch: u64,
        end_epoch: u64,
        epoch_emission: u64,
    ) -> Result<()> {
        instructions::seasons::create_season::create_season(
            ctx,
            start_epoch,
            end_epoch,
            epoch_emission,
        )
    }

    pub fn lock_season(
        ctx: Context<LockSeason>,
        season_index: u64,
        coordinators: Vec<u64>,
    ) -> Result<()> {
        instructions::seasons::lock_season::lock_season(ctx, season_index, coordinators)
    }

    pub fn set_delegation(
        ctx: Context<SetDelegation>,
        coordinator_index: u8,
        total_delegation: u64,
        delta_delegation: i64,
        total_self_delegation: u64,
        delta_self_delegation: i64,
    ) -> Result<()> {
        instructions::set_delegation::set_delegation(
            ctx,
            coordinator_index,
            total_delegation,
            delta_delegation,
            total_self_delegation,
            delta_self_delegation,
        )
    }
}
