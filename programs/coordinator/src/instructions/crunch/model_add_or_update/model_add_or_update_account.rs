use crate::errors::ErrorCode;
use crate::{
    constants::{
        ANCHOR_DISCRIMINATOR, CHECKPOINT_CLAIM_RECORD_SEED, CRUNCHER_SEED,
        CRUNCH_MODELS_CONFIG_SEED, CRUNCH_MODELS_SEED, CRUNCH_SEED, MAX_METADATA_FIELD_LENGTH,
        MAX_MODEL_FIELD_LENGTH, MODEL_SEED,
    },
    state::crunch_models::CrunchModels,
    state::crunch_models::CrunchModelsConfig,
    state::crunch_models_zerocopy::CrunchModelsZeroCopy,
    state::{CheckpointClaimRecord, Crunch, CrunchState, Cruncher, HardwareType, Model, ModelHost},
};
use anchor_lang::prelude::*;
use std::str::FromStr;

#[derive(Accounts)]
#[instruction(crunch_name: String, model_id: String)]
pub struct AddOrUpdateModelAccount<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
        constraint = crunch.state == CrunchState::Started @ ErrorCode::CrunchMustBeStarted
    )]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [CRUNCHER_SEED.as_bytes(), signer.key().as_ref()],
        bump = cruncher.bump,
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account(
        seeds = [
            CHECKPOINT_CLAIM_RECORD_SEED.as_bytes(),
            crunch.key().as_ref(),
            cruncher.key().as_ref()
        ],
        bump = checkpoint_claim_record.bump,
        constraint = checkpoint_claim_record.crunch == crunch.key() @ ErrorCode::CruncherNotRegisteredForCrunch
    )]
    pub checkpoint_claim_record: Account<'info, CheckpointClaimRecord>,

    #[account(
        init_if_needed,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + Model::INIT_SPACE,
        seeds = [MODEL_SEED.as_bytes(), cruncher.key().as_ref(), model_id.as_bytes()],
        bump,
    )]
    pub model: Account<'info, Model>,

    #[account(
        seeds = [CRUNCH_MODELS_SEED.as_bytes(), crunch.key().as_ref()],
        bump,
    )]
    pub crunch_models: Option<Account<'info, CrunchModels>>,

    #[account(mut)]
    pub crunch_models_zero_copy: Option<AccountLoader<'info, CrunchModelsZeroCopy>>,

    #[account(
        seeds = [CRUNCH_MODELS_CONFIG_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_models_config.bump,
    )]
    pub crunch_models_config: Account<'info, CrunchModelsConfig>,

    pub system_program: Program<'info, System>,
}

pub fn add_or_update_model_account(
    ctx: Context<AddOrUpdateModelAccount>,
    model_id: String,
    signature: String,
    code_submission_id_option: Option<String>,
    resource_id_option: Option<String>,
    hardware_type_option: Option<String>,
    desired_state_option: Option<String>,
    model_host: ModelHost,
    metadata: Option<Vec<u8>>,
) -> Result<()> {
    require!(
        model_id.len() <= MAX_MODEL_FIELD_LENGTH as usize,
        ErrorCode::NameTooLong
    );

    let cruncher = &ctx.accounts.cruncher;
    let crunch_models_config = &ctx.accounts.crunch_models_config;

    let model = &mut ctx.accounts.model;
    let checkpoint_claim_record = &ctx.accounts.checkpoint_claim_record;

    let crunch_pubkey = ctx.accounts.crunch.key();
    require!(
        checkpoint_claim_record.crunch == crunch_pubkey,
        ErrorCode::CruncherNotRegisteredForCrunch
    );

    let crunch = &mut ctx.accounts.crunch;
    if !model.initialized {
        let code_submission_id = code_submission_id_option.unwrap_or("".to_string());
        let resource_id = resource_id_option.unwrap_or("".to_string());
        require!(
            code_submission_id.len() <= MAX_MODEL_FIELD_LENGTH as usize,
            ErrorCode::NameTooLong
        );
        require!(
            resource_id.len() <= MAX_MODEL_FIELD_LENGTH as usize,
            ErrorCode::NameTooLong
        );

        let hardware_type = hardware_type_option.unwrap();
        model.initialized = true;
        model.bump = ctx.bumps.model;
        model.owner = cruncher.key();
        model.model_host = model_host;
        model.hardware_type = HardwareType::from_str(&hardware_type).unwrap();
        model.submission_id = code_submission_id;
        model.resource_id = resource_id;
        model.id = model_id;
        model.signature = signature;
    } else {
        if let Some(resource_id) = resource_id_option {
            require!(
                resource_id.len() <= MAX_MODEL_FIELD_LENGTH as usize,
                ErrorCode::NameTooLong
            );
            model.resource_id = resource_id;
        }

        if let Some(submission_id) = code_submission_id_option {
            require!(
                submission_id.len() <= MAX_MODEL_FIELD_LENGTH as usize,
                ErrorCode::NameTooLong
            );

            model.submission_id = submission_id;
        }

        if let Some(ref hardware_type) = hardware_type_option {
            if hardware_type.len() > 0 {
                model.hardware_type = HardwareType::from_str(hardware_type).unwrap();
            }
        }
        model.signature = signature;
    }

    if let Some(metadata) = metadata {
        require!(
            metadata.len() <= MAX_METADATA_FIELD_LENGTH as usize,
            ErrorCode::MetadataTooLong
        );
        model.metadata = metadata;
    }

    if let Some(desired_state) = desired_state_option {
        match crunch_models_config.crunch_models_address {
            Some(expected_zero_copy_address) => {
                let crunch_models_zero_copy_loader = ctx
                    .accounts
                    .crunch_models_zero_copy
                    .as_ref()
                    .ok_or(ErrorCode::CrunchModelsZeroCopyAccountMissing)?;
                require!(
                    crunch_models_zero_copy_loader.key() == expected_zero_copy_address,
                    ErrorCode::CrunchModelsConfigMismatch
                );
                let mut crunch_models_zero_copy = crunch_models_zero_copy_loader.load_mut()?;
                crunch_models_zero_copy.upsert_desired_state(
                    checkpoint_claim_record.cruncher_index,
                    &desired_state,
                    &model.key(),
                    crunch.max_models_per_cruncher,
                )?;
            }
            None => {
                let crunch_models = ctx
                    .accounts
                    .crunch_models
                    .as_mut()
                    .ok_or(ErrorCode::CrunchModelsAccountMissing)?;
                crunch_models.upsert_desired_state(
                    checkpoint_claim_record.cruncher_index,
                    &desired_state,
                    &model.key(),
                    crunch.max_models_per_cruncher,
                )?;
            }
        }
    }

    Ok(())
}
