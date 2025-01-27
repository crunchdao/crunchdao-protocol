pub mod constants;
pub mod errors;
pub mod events;

mod instructions;
mod state;

use anchor_lang::prelude::*;

use crate::instructions::*;
use crate::state::*;

declare_id!("GrsMm23wUGmA2QDMDLqYuYmcb3Tw3tZyKMKygCJ7Rdxz");

#[program]
pub mod coordinator {
    use super::*;

    ////////////////////////////////////////////////////////////
    // Admin Instructions
    ////////////////////////////////////////////////////////////
    pub fn init_config(ctx: Context<InitConfig>, config: CoordinatorConfig) -> Result<()> {
        instructions::init_config(ctx, config)
    }

    pub fn update_coordinator_authority(
        ctx: Context<UpdateCoordinatorAuthority>,
        pub_key: Pubkey,
    ) -> Result<()> {
        instructions::update_coordinator_authority(ctx, pub_key)
    }

    ////////////////////////////////////////////////////////////
    // Coordinator Instructions
    ////////////////////////////////////////////////////////////
    pub fn register_coordinator(ctx: Context<RegisterCoordinator>, name: String) -> Result<()> {
        instructions::register_coordinator(ctx, name)
    }

    pub fn approve_coordinator(
        ctx: Context<ApproveCoordinator>,
        coordinator_pubkey: Pubkey,
    ) -> Result<()> {
        instructions::approve_coordinator(ctx, coordinator_pubkey)
    }

    pub fn create_aggregator(
        ctx: Context<CreateAggregator>, 
        crunch_slug: String,
        slug: String,
        name: String,
        description: String,
        function_type: FunctionType,
        models: String,
    ) -> Result<()>{
        instructions::create_aggregation(ctx, crunch_slug, slug, name, description, function_type, models)
    }

    pub fn set_main_aggregation(
        ctx: Context<SetCurrenCrunchMain>, 
        crunch_crunch_seed: String,
        aggregator_seed: String,
    ) -> Result<()> {
        instructions::set_main_aggregation(ctx, crunch_crunch_seed, aggregator_seed)
    }

    pub fn withdraw_usdc_from_crunch(
        ctx: Context<WithdrawUsdcFromCrunch>,
        amount: u32,
    ) -> Result<()> {
        instructions::withdraw_usdc_from_crunch(ctx, amount)
    }

    pub fn create_cruncher(
        ctx: Context<CreateCruncher>, 
        name: String,
    ) -> Result<()>{
        instructions::create_cruncher(ctx, name)
    }

    pub fn create_crunch(
        ctx: Context<CreateCrunch>,
        slug: String,
        name: String,
        description: String,
        payout_amount: u32,
    ) -> Result<()> {
        instructions::create_crunch(ctx, slug, name, description, payout_amount)
    }

    pub fn start_crunch(
        ctx: Context<StartCrunch>
    ) -> Result<()> {
        instructions::start_crunch(ctx)
    }

    pub fn end_crunch(
        ctx: Context<EndCrunch>
    ) -> Result<()> {
        instructions::end_crunch(ctx)
    }

    pub fn register_cruncher(
        ctx: Context<RegisterCruncher>,
    ) -> Result<()> {
        instructions::register_cruncher(ctx)
    }

    pub fn update_leaderboard(
        ctx: Context<UpdateLeaderboard>,
        entries: Vec<LeaderboardEntry>,
    ) -> Result<()> {
        instructions::update_leaderboard(ctx, entries)
    }

    pub fn payout_reward(
        ctx: Context<PayoutReward>,
        leaderboard_entry_index: u8,
    ) -> Result<()> {
        instructions::payout_reward(ctx, leaderboard_entry_index)
    }

    pub fn payout_margin(
        ctx: Context<PayoutMargin>,
    ) -> Result<()>{
        instructions::payout_margin(ctx)
    }

}
