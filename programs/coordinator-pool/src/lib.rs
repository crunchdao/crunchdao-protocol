pub mod constants;
pub mod errors;
pub mod instructions;
pub mod state;
pub mod utils;

use anchor_lang::prelude::*;
use instructions::*;
use utils::types::frac64;

pub use utils::*;

declare_id!("CR5swbhX9CQQG59Bs9No2UEM7nqgTWW9LYKb8dtbHSvS");

#[program]
pub mod coordinator_pool {
    use super::*;

    pub fn initialize_pool(
        ctx: Context<InitializePool>,
        reward_program_authority: Pubkey,
        base_emission: u64,
        coordinator_min_activation_selfstake: u64,
        coordinator_min_active_stake: u64,
        coordinator_max_effective_stake: u64,
        coordinator_fund_pct: u64,
        staker_fund_pct: u64,
    ) -> Result<()> {
        instructions::admin::initialize_pool::initialize_pool(
            ctx,
            reward_program_authority,
            base_emission,
            coordinator_min_activation_selfstake,
            coordinator_min_active_stake,
            coordinator_max_effective_stake,
            coordinator_fund_pct,
            staker_fund_pct,
        )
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

    pub fn delegate(ctx: Context<Delegate>, amount: u64) -> Result<()> {
        instructions::delegate::delegate(ctx, amount)
    }

    pub fn undelegate(ctx: Context<Undelegate>, position_index: u8, amount: u64) -> Result<()> {
        instructions::undelegate::undelegate(ctx, position_index, amount)
    }

    pub fn merge_delegation_positions(ctx: Context<MergeDelegationPositions>) -> Result<()> {
        instructions::merge_delegation_positions::merge_delegation_positions(ctx)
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

    pub fn propose_reward_program_authority(
        ctx: Context<ProposeRewardAuthority>,
        proposed_authority: Pubkey,
    ) -> Result<()> {
        instructions::admin::propose_reward_program_authority(ctx, proposed_authority)
    }

    pub fn accept_reward_program_authority(ctx: Context<AcceptRewardAuthority>) -> Result<()> {
        instructions::admin::accept_reward_program_authority(ctx)
    }

    pub fn update_base_emission(ctx: Context<UpdateConfig>, base_emission: u64) -> Result<()> {
        instructions::admin::update_config::update_base_emission(ctx, base_emission)
    }

    pub fn update_slash_custody(ctx: Context<UpdateConfig>) -> Result<()> {
        instructions::admin::update_config::update_slash_custody(ctx)
    }

    pub fn create_slash_event(
        ctx: Context<CreateSlashEvent>,
        index: u64,
        slash_ratio: frac64,
        delegate_slash_ratio: frac64,
    ) -> Result<()> {
        instructions::admin::create_slash_event::create_slash_event(
            ctx,
            index,
            slash_ratio,
            delegate_slash_ratio,
        )
    }

    pub fn slash(ctx: Context<Slash>, index: u64) -> Result<()> {
        instructions::slash::slash(ctx, index)
    }

    pub fn update_coordinator_min_activation_selfstake(
        ctx: Context<UpdateConfig>,
        coordinator_min_activation_selfstake: u64,
    ) -> Result<()> {
        instructions::admin::update_config::update_coordinator_min_activation_selfstake(
            ctx,
            coordinator_min_activation_selfstake,
        )
    }

    pub fn update_coordinator_min_active_stake(
        ctx: Context<UpdateConfig>,
        coordinator_min_active_stake: u64,
    ) -> Result<()> {
        instructions::admin::update_config::update_coordinator_min_active_stake(
            ctx,
            coordinator_min_active_stake,
        )
    }

    pub fn update_coordinator_max_effective_stake(
        ctx: Context<UpdateConfig>,
        coordinator_max_effective_stake: u64,
    ) -> Result<()> {
        instructions::admin::update_config::update_coordinator_max_effective_stake(
            ctx,
            coordinator_max_effective_stake,
        )
    }

    pub fn update_coordinator_fund_pct(
        ctx: Context<UpdateConfig>,
        coordinator_fund_pct: u64,
    ) -> Result<()> {
        instructions::admin::update_config::update_coordinator_fund_pct(ctx, coordinator_fund_pct)
    }

    pub fn update_staker_fund_pct(ctx: Context<UpdateConfig>, staker_fund_pct: u64) -> Result<()> {
        instructions::admin::update_config::update_staker_fund_pct(ctx, staker_fund_pct)
    }

    pub fn validate_min_stake(ctx: Context<ValidateMinStake>, coordinator: Pubkey) -> Result<()> {
        instructions::validate_min_stake::validate_min_stake(ctx, coordinator)
    }

    pub fn add_emission_checkpoint(
        ctx: Context<AddEmissionCheckpoint>,
        cruncher_indices: Vec<u32>,
        cruncher_rewards: Vec<u64>,
        compute_provider_pubkeys: Vec<Pubkey>,
        compute_provider_rewards: Vec<u64>,
        data_provider_pubkeys: Vec<Pubkey>,
        data_provider_rewards: Vec<u64>,
    ) -> Result<()> {
        instructions::add_emission_checkpoint::add_emission_checkpoint(
            ctx,
            cruncher_indices,
            cruncher_rewards,
            compute_provider_pubkeys,
            compute_provider_rewards,
            data_provider_pubkeys,
            data_provider_rewards,
        )
    }

    pub fn set_coordinator_crunch_emission_config(
        ctx: Context<SetCoordinatorCrunchEmissionConfig>,
        cruncher_emission_amount: u64,
        dataprovider_emission_amount: u64,
        compute_provider_emission_amount: u64,
    ) -> Result<()> {
        instructions::set_coordinator_crunch_emission_config::set_coordinator_crunch_emission_config(
            ctx,
            cruncher_emission_amount,
            dataprovider_emission_amount,
            compute_provider_emission_amount,
        )
    }
    pub fn set_crunch_emission_config(
        ctx: Context<SetCrunchEmissionConfig>,
        crunch: Pubkey,
        cruncher_emission_amount: u64,
        dataprovider_emission_amount: u64,
        compute_provider_emission_amount: u64,
    ) -> Result<()> {
        instructions::set_crunch_emission_config::set_crunch_emission_config(
            ctx,
            crunch,
            cruncher_emission_amount,
            dataprovider_emission_amount,
            compute_provider_emission_amount,
        )
    }

    pub fn update_coordinator_emission_config(
        ctx: Context<UpdateCoordinatorEmissionConfig>,
        coordinator_pct: u64,
        staker_pct: u64,
        crunch_fund_pct: u64,
    ) -> Result<()> {
        instructions::update_coordinator_emission_config::update_coordinator_emission_config(
            ctx,
            coordinator_pct,
            staker_pct,
            crunch_fund_pct,
        )
    }

    pub fn map_address_to_next_index(
        ctx: Context<MapAddressToNextIndex>,
        address: Pubkey,
    ) -> Result<()> {
        instructions::map_address_to_index::map_address_to_next_index(ctx, address)
    }
}
