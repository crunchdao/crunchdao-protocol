use crate::errors::ErrorCode;
use crate::state::crunch_models_zerocopy::{ActiveModel, CrunchModels, DesiredState};
use crate::{
    constants::{
        ANCHOR_DISCRIMINATOR, CHECKPOINT_CLAIM_RECORD_SEED, CRUNCHER_SEED, CRUNCH_SEED,
        MAX_METADATA_FIELD_LENGTH, MAX_MODEL_FIELD_LENGTH, MODEL_SEED,
    },
    state::{CheckpointClaimRecord, Crunch, CrunchState, Cruncher, HardwareType, Model, ModelHost},
};
use anchor_lang::prelude::*;
use std::str::FromStr;

#[derive(Accounts)]
#[instruction(crunch_name: String, model_id: String)]
pub struct AddOrUpdateModelZeroCopy<'info> {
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

    #[account(mut)]
    pub crunch_models_zero_copy: AccountLoader<'info, CrunchModels>,

    pub system_program: Program<'info, System>,
}

pub fn add_or_update_model_zero_copy(
    ctx: Context<AddOrUpdateModelZeroCopy>,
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

    let crunch_models_zero_copy = &mut ctx.accounts.crunch_models_zero_copy.load_mut()?;

    let model_by_model_id_index_option =
        crunch_models_zero_copy
            .models
            .iter()
            .position(|active_model| {
                active_model.cruncher_index == checkpoint_claim_record.cruncher_index
                    && active_model.model_key == model.key()
            });

    if let Some(desired_state) = desired_state_option {
        match model_by_model_id_index_option {
            Some(_) => {
                if desired_state.trim().len() > 0 {
                    let active_model = &mut crunch_models_zero_copy.models
                        [model_by_model_id_index_option.unwrap()];
                    active_model.desired_state =
                        DesiredState::from_str(&desired_state).unwrap() as u8;
                }
            }
            None => {
                //this is the path for adding a new model for a cruncher
                //this assumes that when you add a model you always set the desired state
                let active_models_for_cruncher_count = crunch_models_zero_copy
                    .models
                    .iter()
                    .filter(|active_model| {
                        active_model.cruncher_index == checkpoint_claim_record.cruncher_index
                    })
                    .count();

                //only add the model if we are not at max models for the cruncher
                if active_models_for_cruncher_count >= crunch.max_models_per_cruncher.into() {
                    return Err(ErrorCode::CruncherAlreadyHasMaxModels.into());
                }

                let active_model = ActiveModel {
                    model_key: model.key(),
                    desired_state: DesiredState::from_str(&desired_state).unwrap() as u8,
                    _padding1: 0,
                    cruncher_index: checkpoint_claim_record.cruncher_index,
                    _padding2: 0,
                };
                let next_index = crunch_models_zero_copy.next_model_id;
                crunch_models_zero_copy.models[next_index as usize] = active_model;
                crunch_models_zero_copy.next_model_id += 1;
            }
        }
    }

    Ok(())
}
