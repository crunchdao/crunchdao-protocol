pub mod constants;
pub mod errors;
pub mod events;

mod instructions;
mod state;

use anchor_lang::prelude::*;

use crate::instructions::*;
use crate::state::*;

declare_id!("H9SoxrGsTYonm2wsz2HTq39CVXVo3oQZFG87YGaSxnA3");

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

    pub fn update_coordinator_usdcmint(
        ctx: Context<UpdateCoordinatorUSDCMint>,
        usdc_mint: Pubkey,
    ) -> Result<()> {
        instructions::update_coordinator_usdcmint(ctx, usdc_mint)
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

    pub fn withdraw_usdc_from_crunch(
        ctx: Context<WithdrawUsdcFromCrunch>,
        amount: u64,
    ) -> Result<()> {
        instructions::withdraw_usdc_from_crunch(ctx, amount)
    }

    pub fn create_cruncher(
        ctx: Context<CreateCruncher>, 
        name: String,
    ) -> Result<()>{
        instructions::create_cruncher(ctx, name)
    }

    pub fn add_model(
        ctx: Context<AddModel>,
        model_id: String,
        signature: String,
        submission_id: String, resource_id: String, 
        hardware_type: String, desired_state: String
    ) -> Result<()>{
        instructions::add_model(ctx, model_id, signature, submission_id, resource_id, 
        hardware_type, desired_state)
    }

    pub fn update_model(
        ctx: Context<UpdateModel>,
        model_id: String,
        signature: String,
        resource_id: Option<String>, submission_id: Option<String>, desired_state: Option<String>
    ) -> Result<()>{
        instructions::update_model(ctx, model_id, signature, submission_id, resource_id, desired_state)
    }

    pub fn create_crunch(
        ctx: Context<CreateCrunch>,
        name: String,
        payout_amount: u64,
    ) -> Result<()> {
        instructions::create_crunch(ctx, name, payout_amount)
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
        name: String,
    ) -> Result<()> {
        instructions::register_cruncher(ctx, name)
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

    pub fn payout_checkpoint_base(
        ctx: Context<PayoutCheckpointBase>,
    ) -> Result<()>{
        instructions::payout_checkpoint_base(ctx)
    }

    pub fn payout_checkpoint_initialize(
        ctx: Context<PayoutCheckpointInitialize>,
        checkpoint_index: String,
        start: u64,
        end: u64,
        prizes: Vec<CheckpointPrizeRequest>
    ) -> Result<()>{
        instructions::payout_checkpoint_initialize(ctx, checkpoint_index, start, end, prizes)
    }

    pub fn payout_checkpoint_transfer(
        ctx: Context<PayoutCheckpointTransfer>,
        checkpoint_index: String, price_index: u16
    ) -> Result<()>{
        instructions::payout_checkpoint_transfer(ctx, checkpoint_index, price_index)
    }
}
