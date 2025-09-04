use crate::{
    constants::{CRUNCHER_SEED, CRUNCH_MODELS_SEED, CRUNCH_SEED, MAX_METADATA_FIELD_LENGTH, MAX_MODEL_FIELD_LENGTH, MODEL_SEED},
    state::{Crunch, CrunchModels, CrunchState, Cruncher, DesiredState, HardwareType, Model},
};
use anchor_lang::prelude::*;
use std::str::FromStr;

use crate::errors::ErrorCode;

#[derive(Accounts)]
#[instruction(crunch_name: String, model_id: String)]
pub struct UpdateModel<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()], 
        bump = crunch.bump,
        constraint = crunch.state == CrunchState::Started @ ErrorCode::CrunchMustBeStarted)]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [CRUNCHER_SEED.as_bytes(), signer.key().as_ref()],
        bump = cruncher.bump,
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account(
        mut,
        seeds = [MODEL_SEED.as_bytes(), cruncher.key().as_ref(), model_id.as_bytes()],
        bump = model.bump,
    )]
    pub model: Account<'info, Model>,

    #[account(
        mut,
        seeds = [CRUNCH_MODELS_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_models.bump,
    )]
    pub crunch_models: Account<'info, CrunchModels>,

    pub system_program: Program<'info, System>,
}

pub fn update_model(
    ctx: Context<UpdateModel>,
    _model_id: String,
    signature: String,
    submission_id: Option<String>,
    resource_id: Option<String>,
    hardware_type: Option<String>,
    desired_state: Option<String>,
    metadata: Option<Vec<u8>>,
) -> Result<()> {
    let cruncher = &ctx.accounts.cruncher;
    let crunch = &ctx.accounts.crunch;

    let model = &mut ctx.accounts.model;
    require!(
        model.owner == cruncher.key(),
        ErrorCode::OnlyOwnerCanUpdateModel
    );

    let crunch_models = &mut ctx.accounts.crunch_models;

    //find the index of the cruncher in the crunch
    let index_of_cruncher_option = crunch
        .crunchers
        .iter()
        .position(|&cruncher_key| cruncher_key == cruncher.key());
    require!(
        index_of_cruncher_option.is_some(),
        ErrorCode::CruncherNotRegisteredForCrunch
    );
    let index_of_cruncher = index_of_cruncher_option.unwrap();

    //get the active model index by model_id
    let model_by_model_id_index_option = crunch_models.models.iter().position(|active_model| {
        active_model.cruncher_index == index_of_cruncher as u16
            && active_model.model_key == model.key()
    });
    require!(
        model_by_model_id_index_option.is_some(),
        ErrorCode::ModelToUpdateNotFound
    );

    let model_by_model_id_index = model_by_model_id_index_option.unwrap();

    // SECURITY VULNERABILITY - CRITICAL: Panic-Based Error Handling in State Transitions
    // ATTACK VECTOR: The .unwrap() call can panic if an invalid desired_state string is provided,
    // causing the program to crash and potentially corrupt competition state.
    // REMEDY: Replace .unwrap() with proper error handling:
    // Use .map_err(|_| ErrorCode::InvalidDesiredState)? instead of .unwrap()
    
    if let Some(desired_state) = desired_state {
        let active_model = &mut crunch_models.models[model_by_model_id_index];
        active_model.desired_state = DesiredState::from_str(&desired_state).unwrap();
    }

    if let Some(resource_id) = resource_id {
        require!(
            resource_id.len() <= MAX_MODEL_FIELD_LENGTH as usize,
            ErrorCode::NameTooLong
        );
        model.resource_id = resource_id;
    }

    if let Some(submission_id) = submission_id {
        require!(
            submission_id.len() <= MAX_MODEL_FIELD_LENGTH as usize,
            ErrorCode::NameTooLong
        );

        model.submission_id = submission_id;
    }

    // SECURITY VULNERABILITY - CRITICAL: Another Panic-Based Error Handling
    // ATTACK VECTOR: Similar to above, invalid hardware_type strings can crash the program.
    // REMEDY: Replace .unwrap() with proper error handling for hardware_type parsing.
    
    if let Some(hardware_type) = hardware_type {
        model.hardware_type = HardwareType::from_str(&hardware_type).unwrap();
    }

    // SECURITY VULNERABILITY - MEDIUM: Insufficient Input Validation
    // ATTACK VECTOR: Metadata field accepts arbitrary byte arrays without content validation.
    // Malicious actors could inject harmful data or use excessive storage.
    // REMEDY: Add content validation for metadata field:
    // 1. Validate metadata format/structure if expected
    // 2. Sanitize input to prevent storage of malicious data
    // 3. Consider rate limiting metadata updates per model
    
    if let Some(metadata) = metadata {
        require!(
            metadata.len() <= MAX_METADATA_FIELD_LENGTH as usize,
            ErrorCode::MetadataTooLong
        );
        model.metadata = metadata;
    }

    model.signature = signature;

    Ok(())
}
