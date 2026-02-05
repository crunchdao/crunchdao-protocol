pub mod constants;
pub mod errors;
pub mod events;

mod instructions;
mod state;

use anchor_lang::prelude::*;

use crate::instructions::*;
use crate::state::*;

declare_id!("CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN");

#[program]
pub mod coordinator {
    use super::*;

    ////////////////////////////////////////////////////////////
    // Admin Instructions
    ////////////////////////////////////////////////////////////
    pub fn init_config(ctx: Context<InitConfig>, config: CoordinatorConfig) -> Result<()> {
        instructions::init_config(ctx, config)
    }

    pub fn propose_coordinator_authority(
        ctx: Context<UpdateCoordinatorConfig>,
        pub_key: Pubkey,
    ) -> Result<()> {
        instructions::propose_coordinator_authority(ctx, pub_key)
    }

    pub fn accept_coordinator_authority(ctx: Context<UpdateCoordinatorConfig>) -> Result<()> {
        instructions::accept_coordinator_authority(ctx)
    }

    pub fn update_burn_margin_percentage(
        ctx: Context<UpdateCoordinatorConfig>,
        burn_margin_percentage: u8,
    ) -> Result<()> {
        instructions::update_burn_margin_percentage(ctx, burn_margin_percentage)
    }

    pub fn update_foundation_margin_percentage(
        ctx: Context<UpdateCoordinatorConfig>,
        foundation_margin_percentage: u8,
    ) -> Result<()> {
        instructions::update_foundation_margin_percentage(ctx, foundation_margin_percentage)
    }

    pub fn update_foundation_wallet(
        ctx: Context<UpdateCoordinatorConfig>,
        foundation_wallet: Pubkey,
    ) -> Result<()> {
        instructions::update_foundation_wallet(ctx, foundation_wallet)
    }

    pub fn update_burn_wallet(
        ctx: Context<UpdateCoordinatorConfig>,
        burn_wallet: Pubkey,
    ) -> Result<()> {
        instructions::update_burn_wallet(ctx, burn_wallet)
    }

    pub fn update_claim_expiry_seconds(
        ctx: Context<UpdateCoordinatorConfig>,
        claim_expiry_seconds: u32,
    ) -> Result<()> {
        instructions::update_claim_expiry_seconds(ctx, claim_expiry_seconds)
    }

    pub fn init_crunch_registration_state(
        ctx: Context<InitCrunchRegistrationState>,
        crunch_name: String,
        next_index: u16,
    ) -> Result<()> {
        instructions::init_crunch_registration_state(ctx, crunch_name, next_index)
    }

    pub fn compact_unused_crunchers(
        ctx: Context<CompactUnusedCrunchers>,
        crunch_name: String,
    ) -> Result<()> {
        instructions::compact_unused_crunchers(ctx, crunch_name)
    }

    pub fn reset_crunch_crunchers(
        ctx: Context<ResetCrunchCrunchers>,
        crunch_name: String,
    ) -> Result<()> {
        instructions::reset_crunch_crunchers(ctx, crunch_name)
    }

    pub fn create_hotkey_for_cruncher(
        ctx: Context<CreateHotkeyForCruncher>,
        hotkey: Pubkey,
    ) -> Result<()> {
        instructions::create_hotkey_for_cruncher(ctx, hotkey)
    }

    pub fn create_hotkey_for_coordinator(
        ctx: Context<CreateHotkeyForCoordinator>,
        hotkey: Pubkey,
    ) -> Result<()> {
        instructions::create_hotkey_for_coordinator(ctx, hotkey)
    }

    ////////////////////////////////////////////////////////////
    // Coordinator Instructions
    ////////////////////////////////////////////////////////////
    pub fn register_coordinator(
        ctx: Context<RegisterCoordinator>,
        name: String,
        hotkey: Pubkey,
    ) -> Result<()> {
        instructions::register_coordinator(ctx, name, hotkey)
    }

    pub fn approve_coordinator(ctx: Context<ApproveCoordinator>) -> Result<()> {
        instructions::approve_coordinator(ctx)
    }

    pub fn reject_coordinator(ctx: Context<RejectCoordinator>) -> Result<()> {
        instructions::reject_coordinator(ctx)
    }

    pub fn coordinator_foundation_takeover(
        ctx: Context<CoordinatorFoundationTakeover>,
        _crunch_name: String,
    ) -> Result<()> {
        instructions::coordinator_foundation_takeover(ctx)
    }

    pub fn drain_usdc(ctx: Context<DrainUsdc>, _crunch_name: String) -> Result<()> {
        instructions::drain_usdc(ctx)
    }

    pub fn create_cruncher(ctx: Context<CreateCruncher>, name: String) -> Result<()> {
        instructions::create_cruncher(ctx, name)
    }

    pub fn purge_unused_crunchers(
        ctx: Context<PurgeUnusedCrunchers>,
        crunch_name: String,
    ) -> Result<()> {
        instructions::purge_unused_crunchers(ctx, crunch_name)
    }

    pub fn add_model(
        ctx: Context<AddOrUpdateModel>,
        _crunch_name: String, //just here for the instructions in the Context<AddOrUpdateModel>
        model_id: String,
        signature: String,
        submission_id: String,
        resource_id: String,
        hardware_type: String,
        desired_state: String,
        metadata: Option<Vec<u8>>,
    ) -> Result<()> {
        instructions::add_or_update_model(
            ctx,
            model_id,
            signature,
            Option::from(submission_id),
            Option::from(resource_id),
            Option::from(hardware_type),
            Option::from(desired_state),
            ModelHost::AWSECS,
            metadata,
        )
    }

    pub fn add_or_update_model(
        ctx: Context<AddOrUpdateModel>,
        _crunch_name: String, //just here for the instructions in the Context<AddOrUpdateModel>
        model_id: String,
        signature: String,
        submission_id: Option<String>,
        resource_id: Option<String>,
        hardware_type: Option<String>,
        desired_state: Option<String>,
        metadata: Option<Vec<u8>>,
    ) -> Result<()> {
        instructions::add_or_update_model(
            ctx,
            model_id,
            signature,
            submission_id,
            resource_id,
            hardware_type,
            desired_state,
            ModelHost::AWSECS,
            metadata,
        )
    }

    // The `add_model_phala` function uses empty strings for `signature`, `submission_id`, and `resource_id`
    // because these fields are not applicable for models hosted on the PHALA platform. These placeholders
    // are used to satisfy the function signature of `add_model` while maintaining compatibility with
    // the broader system design.
    pub fn add_model_phala(
        ctx: Context<AddOrUpdateModel>,
        _crunch_name: String, //just here for the instructions in the Context<AddModel>
        model_id: String,
        metadata: Option<Vec<u8>>,
    ) -> Result<()> {
        instructions::add_or_update_model(
            ctx,
            model_id,
            "".to_string(),
            Option::from("".to_string()),
            Option::from("".to_string()),
            Option::from("CPU".to_string()),
            Option::from("START".to_string()),
            ModelHost::PHALA,
            metadata,
        )
    }

    pub fn update_model(
        ctx: Context<UpdateModel>,
        _crunch_name: String, //just here for the instructions in the Context<UpdateModel>
        model_id: String,
        signature: String,
        submission_id: Option<String>,
        resource_id: Option<String>,
        hardware_type: Option<String>,
        desired_state: Option<String>,
        metadata: Option<Vec<u8>>,
    ) -> Result<()> {
        instructions::update_model(
            ctx,
            model_id,
            signature,
            submission_id,
            resource_id,
            hardware_type,
            desired_state,
            metadata,
        )
    }

    pub fn create_crunch(
        ctx: Context<CreateCrunch>,
        name: String,
        payout_amount: u64,
        max_models_per_cruncher: u8,
    ) -> Result<()> {
        instructions::create_crunch(ctx, name, payout_amount, max_models_per_cruncher)
    }

    pub fn start_crunch(ctx: Context<StartCrunch>, _crunch_name: String) -> Result<()> {
        instructions::start_crunch(ctx)
    }

    pub fn end_crunch(ctx: Context<EndCrunch>, _crunch_name: String) -> Result<()> {
        instructions::end_crunch(ctx)
    }

    pub fn register_cruncher(
        ctx: Context<RegisterCruncher>,
        _crunch_name: String,
        name: String,
        smp_hotkey: Pubkey,
    ) -> Result<()> {
        instructions::register_cruncher(ctx, name, smp_hotkey)
    }

    pub fn payout_margin(
        ctx: Context<PayoutMargin>,
        _crunch_name: String, //just here for the instructions in the Context<PayoutMargin>
    ) -> Result<()> {
        instructions::payout_margin(ctx)
    }

    pub fn checkpoint_initialize(
        ctx: Context<CheckpointInitialize>,
        _crunch_name: String, //just here for the instructions in the Context<PayoutCheckpointInitialize>
        prizes: Vec<CheckpointPrizeRequest>,
        is_last_batch: bool,
    ) -> Result<()> {
        instructions::checkpoint_initialize(ctx, prizes, is_last_batch)
    }

    pub fn checkpoint_add_prizes(
        ctx: Context<CheckpointAddPrizes>,
        _crunch_name: String, //just here for the instructions in the Context<PayoutCheckpointInitialize>
        checkpoint_index: u16,
        prizes: Vec<CheckpointPrizeRequest>,
        is_last_batch: bool,
    ) -> Result<()> {
        instructions::checkpoint_add_prizes(ctx, checkpoint_index, prizes, is_last_batch)
    }

    pub fn checkpoint_claim(
        ctx: Context<CheckpointClaim>,
        _crunch_name: String, //just here for the instructions in the Context<PayoutCheckpointInitialize>
    ) -> Result<()> {
        instructions::checkpoint_claim(ctx)
    }

    pub fn reset_hotkey(ctx: Context<ResetHotkey>, hotkey: Pubkey) -> Result<()> {
        instructions::reset_hotkey(ctx, hotkey)
    }

    pub fn set_coordinator_certificate(
        ctx: Context<SetCoordinatorCertificate>,
        cert_hash: [u8; 32],
        slot: u8,
    ) -> Result<()> {
        instructions::set_coordinator_certificate(ctx, cert_hash, slot)
    }
}
