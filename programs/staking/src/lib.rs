pub mod constants;
pub mod errors;
pub mod instructions;
pub mod sqrt_bonding_curve;
pub mod state;
pub mod utils;

use anchor_lang::prelude::*;

use instructions::*;
use state::*;

declare_id!("H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc");
//the program id to run the tests, not sure why it's different from the one in persistant validator
//declare_id!("4hwriyC35sG9PngTHPAtbQM5RaL3usUxZeLGyUBYFvPJ");

#[program]
pub mod staking {

    use super::*;

    pub fn init_config(ctx: Context<InitStakingConfig>, config: StakingConfig) -> Result<()> {
        instructions::init_config::init_config(ctx, config)
    }

    pub fn update_config(ctx: Context<UpdateConfig>, config: StakingConfig) -> Result<()> {
        instructions::update_config::update_config(ctx, config)
    }

    ////////////////////////////////////////////////////////////
    /// Pool Creation
    ////////////////////////////////////////////////////////////
    pub fn create_staking_pool(ctx: Context<CreateStakingPool>, coordinator: Pubkey) -> Result<()> {
        instructions::staking_pool::create_staking_pool(ctx, coordinator)
    }

    pub fn set_coordinator_stake_account(
        ctx: Context<SetCoordinatorStakeAccount>,
        coordinator_pda: Pubkey,
    ) -> Result<()> {
        instructions::set_coordinator_stake_account::set_coordinator_stake_account(
            ctx,
            coordinator_pda,
        )
    }

    ////////////////////////////////////////////////////////////
    /// Creating a stake account
    ////////////////////////////////////////////////////////////
    pub fn create_stake_account(ctx: Context<CreateStakeAccount>) -> Result<()> {
        instructions::deposit::create_stake_account(ctx)
    }

    pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
        instructions::withdraw::withdraw(ctx, amount)
    }

    ////////////////////////////////////////////////////////////
    /// Staking
    ////////////////////////////////////////////////////////////
    pub fn stake(ctx: Context<Stake>, coordinator: Pubkey, amount: u64) -> Result<()> {
        instructions::stake::stake(ctx, coordinator, amount)
    }

    pub fn unstake(ctx: Context<Unstake>, coordinator: Pubkey, amount: u64) -> Result<()> {
        instructions::unstake::unstake(ctx, coordinator, amount)
    }

    /////////////////////////////////////////////////////////////
    /// Advance Staking Pool Record
    /////////////////////////////////////////////////////////////
    pub fn advance_staking_pool_record(ctx: Context<AdvanceStakingPool>) -> Result<()> {
        instructions::advance_staking_pool::advance_staking_pool(ctx)
    }

    pub fn create_streamflow_metadata(
        ctx: Context<CreateStreamflowMetadata>,
        streamflow_metadata_key: Pubkey,
    ) -> Result<()> {
        instructions::create_streamflow_metadata::create_streamflow_metadata(
            ctx,
            streamflow_metadata_key,
        )
    }

    pub fn create_voter_record(ctx: Context<CreateVoterRecord>) -> Result<()> {
        instructions::create_voter_record::create_voter_record(ctx)
    }

    pub fn update_voter_weight(
        ctx: Context<UpdateVoterWeight>,
        action: voter_weight_record::VoterWeightAction,
    ) -> Result<()> {
        instructions::update_voter_weight::update_voter_weight(ctx, action)
    }

    pub fn create_staking_governance_pool(
        ctx: Context<CreateStakingGovernancePoolContext>,
    ) -> Result<()> {
        instructions::staking_governance_pool_create::create_staking_governance_pool(ctx)
    }

    pub fn stake_governance(ctx: Context<StakeGovernanceContext>, amount: u64) -> Result<()> {
        instructions::stake_governance::stake_governance(ctx, amount)
    }
}
