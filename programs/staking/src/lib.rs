pub mod constants;
pub mod errors;
pub mod instructions;
pub mod sqrt_bonding_curve;
pub mod state;
pub mod utils;

use anchor_lang::prelude::*;

use instructions::*;
use state::*;

declare_id!("F5JK739h8ADzhG5xGwezYcYVq4enYM1LPuCkbwQg13G2");

#[program]
pub mod staking {

    use super::*;

    pub fn init_config(ctx: Context<InitStakingConfig>, config: StakingConfig) -> Result<()> {
        instructions::init_config::init_config(ctx, config)
    }

    pub fn update_config(ctx: Context<UpdateConfig>, config: StakingConfig) -> Result<()> {
        instructions::update_config::update_config(ctx, config)
    }

    pub fn propose_staking_admin_authority(
        ctx: Context<UpdateAuthority>,
        proposed_admin: Pubkey,
    ) -> Result<()> {
        instructions::propose_staking_admin_authority(ctx, proposed_admin)
    }

    pub fn accept_staking_admin_authority(ctx: Context<UpdateAuthority>) -> Result<()> {
        instructions::accept_staking_admin_authority(ctx)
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

    pub fn create_stake_account(ctx: Context<CreateStakeAccount>) -> Result<()> {
        instructions::create_stake_account::create_stake_account(ctx)
    }

    pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
        instructions::withdraw::withdraw(ctx, amount)
    }

    pub fn create_streamflow_metadata(
        ctx: Context<CreateStreamflowMetadata>,
        streamflow_owner_wallet: Pubkey,
        streamflow_account_key: Pubkey,
    ) -> Result<()> {
        instructions::create_streamflow_metadata::create_streamflow_metadata(
            ctx,
            streamflow_owner_wallet,
            streamflow_account_key,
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

    pub fn mark_staking_account_as_coordinator(
        ctx: Context<MarkStakingAccountAsCoordinator>,
    ) -> Result<()> {
        instructions::mark_staking_account_as_coordinator::mark_staking_account_as_coordinator(ctx)
    }

    pub fn create_position(
        ctx: Context<CreatePosition>,
        target_with_parameters: TargetWithParameters,
        amount: u64,
    ) -> Result<()> {
        instructions::create_position::create_position(ctx, target_with_parameters, amount)
    }

    pub fn close_position(
        ctx: Context<ClosePosition>,
        index: u8,
        target_with_parameters: TargetWithParameters,
        amount: u64,
    ) -> Result<()> {
        instructions::close_position::close_position(ctx, index, target_with_parameters, amount)
    }

    pub fn merge_target_positions(
        ctx: Context<MergeTargetPositions>,
        target_with_parameters: TargetWithParameters,
    ) -> Result<()> {
        instructions::merge_target_positions::merge_target_positions(ctx, target_with_parameters)
    }

    // Hack to allow exporting the Position type in the IDL
    pub fn export_position_type(
        _ctx: Context<InitStakingConfig>,
        _position: Position,
    ) -> Result<()> {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_program_id_matches_shared_constant() {
        assert_eq!(
            crate::ID,
            shared::constants::STAKING_PROGRAM_ID,
            "Staking program ID must match shared::constants::STAKING_PROGRAM_ID"
        );
    }
}
