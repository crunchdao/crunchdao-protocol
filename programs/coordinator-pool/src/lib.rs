pub mod constants;
pub mod errors;
pub mod instructions;
pub mod state;
pub mod utils;

use anchor_lang::prelude::*;
use instructions::*;
use utils::types::frac64;

pub use utils::*;

declare_id!("h6xvdujoHa6FNB42JeC3pktXyssShCUX5BKzeJGCKix");

#[program]
pub mod coordinator_pool {
    use super::*;

    pub fn initialize_pool(
        ctx: Context<InitializePool>,
        reward_program_authority: Pubkey,
        y: frac64,
        coordinator_min_activation_amount: u64,
    ) -> Result<()> {
        instructions::admin::initialize_pool::initialize_pool(
            ctx,
            reward_program_authority,
            y,
            coordinator_min_activation_amount,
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

    pub fn update_y(ctx: Context<UpdateConfig>, y: frac64) -> Result<()> {
        instructions::admin::update_config::update_y(ctx, y)
    }

    pub fn update_slash_custody(ctx: Context<UpdateSlashCustody>) -> Result<()> {
        instructions::admin::update_slash_custody::update_slash_custody(ctx)
    }

    pub fn create_slash_event(
        ctx: Context<CreateSlashEvent>,
        coordinator: Pubkey,
        index: u64,
        slash_ratio: frac64,
    ) -> Result<()> {
        instructions::admin::create_slash_event::create_slash_event(
            ctx,
            coordinator,
            index,
            slash_ratio,
        )
    }

    pub fn slash(ctx: Context<Slash>, coordinator: Pubkey, index: u64) -> Result<()> {
        instructions::slash::slash(ctx, coordinator, index)
    }

    pub fn update_coordinator_min_activation_amount(
        ctx: Context<UpdateConfig>,
        coordinator_min_activation_amount: u64,
    ) -> Result<()> {
        instructions::admin::update_config::update_coordinator_min_activation_amount(
            ctx,
            coordinator_min_activation_amount,
        )
    }

    pub fn validate_min_stake(ctx: Context<ValidateMinStake>, coordinator: Pubkey) -> Result<()> {
        instructions::validate_min_stake::validate_min_stake(ctx, coordinator)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
}
