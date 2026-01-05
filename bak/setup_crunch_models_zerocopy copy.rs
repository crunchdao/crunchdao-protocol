use crate::errors::ErrorCode;
use crate::state::crunch_models::CrunchModels;
use crate::state::crunch_models::CrunchModelsConfig;
use crate::state::crunch_models_zerocopy::{
    ActiveModel as ActiveModelZeroCopy, CrunchModelsZeroCopy,
};
use crate::{
    constants::{ANCHOR_DISCRIMINATOR, CRUNCH_MODELS_CONFIG_SEED, CRUNCH_MODELS_SEED, CRUNCH_SEED},
    state::{Crunch, CrunchState},
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct SetupCrunchModelsZeroCopy<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump
    )]
    pub crunch: Account<'info, Crunch>,

    #[account(
        init_if_needed,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + CrunchModelsConfig::INIT_SPACE,
        seeds = [CRUNCH_MODELS_CONFIG_SEED.as_bytes(), crunch.key().as_ref()],
        bump,
    )]
    pub crunch_models_config: Account<'info, CrunchModelsConfig>,

    #[account()]
    pub crunch_models: Option<Account<'info, CrunchModels>>,

    #[account(mut)]
    pub crunch_models_zero_copy: Option<AccountLoader<'info, CrunchModelsZeroCopy>>,

    pub system_program: Program<'info, System>,
}

pub fn setup_crunch_models_zerocopy(ctx: Context<SetupCrunchModelsZeroCopy>) -> Result<()> {
    let crunch = &ctx.accounts.crunch;
    let crunch_models_config = &mut ctx.accounts.crunch_models_config;
    if crunch_models_config.bump == 0 {
        crunch_models_config.bump = ctx.bumps.crunch_models_config;
    }

    //if crunch_models_zero_copy is not set this will initialize the crunch_models_config with an empty crunch_models_config.address
    //can be used create the crunch_models_config for existing crunches to initialize the crunch_models_config

    //when it is an existing crunch and crunch_models was passed in we will migrate the active models
    //to the zerocopy account
    if let Some(crunch_models_zero_copy) = &mut ctx.accounts.crunch_models_zero_copy {
        require!(
            crunch_models_config
                .crunch_models_zerocopy_address
                .is_none(),
            ErrorCode::ZeroCopyCrunchModelsAlreadySetup
        );

        crunch_models_config.crunch_models_zerocopy_address = Some(crunch_models_zero_copy.key());

        let crunch_models_maybe = &mut ctx.accounts.crunch_models;

        let crunch_models_zero_copy_account = &mut crunch_models_zero_copy.load_mut()?;

        if let Some(crunch_models) = crunch_models_maybe {
            //check the seed constraints in the code, it is not possible to combine seeds with optional accounts
            let (expected_models_pda, expected_bump) = Pubkey::find_program_address(
                &[CRUNCH_MODELS_SEED.as_bytes(), crunch.key().as_ref()],
                ctx.program_id,
            );

            // Check the address/bump matches what the program expects.
            require_keys_eq!(
                crunch_models.key(),
                expected_models_pda,
                ErrorCode::CrunchModelsMismatch
            );

            require_eq!(
                crunch_models.bump,
                expected_bump,
                ErrorCode::CrunchModelsMismatch
            );

            crunch_models_zero_copy_account.crunch_id = crunch_models.crunch_id;
            crunch_models.models.iter().for_each(|active_model| {
                let active_model_zero_copy = ActiveModelZeroCopy {
                    model_key: active_model.model_key,
                    desired_state: active_model.desired_state.clone() as u8,
                    _padding1: 0,
                    cruncher_index: active_model.cruncher_index,
                    _padding2: 0,
                };
                let next_index = crunch_models_zero_copy_account.next_model_id;
                crunch_models_zero_copy_account.models[next_index as usize] =
                    active_model_zero_copy;
                crunch_models_zero_copy_account.next_model_id += 1;
            });
        }
    }

    Ok(())
}
