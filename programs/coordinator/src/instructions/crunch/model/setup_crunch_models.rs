use crate::state::crunch_models::CrunchModels;
use crate::state::crunch_models::CrunchModelsConfig;
use crate::{
    constants::{ANCHOR_DISCRIMINATOR, CRUNCH_MODELS_CONFIG_SEED, CRUNCH_MODELS_SEED, CRUNCH_SEED},
    state::Crunch,
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct SetupCrunchModels<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
    )]
    pub crunch: Account<'info, Crunch>,

    #[account(
        init,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + CrunchModelsConfig::INIT_SPACE,
        seeds = [CRUNCH_MODELS_CONFIG_SEED.as_bytes(), crunch.key().as_ref()],
        bump,
    )]
    pub crunch_models_config: Account<'info, CrunchModelsConfig>,

    #[account(
        init_if_needed,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + CrunchModels::INIT_SPACE,
        seeds = [CRUNCH_MODELS_SEED.as_bytes(), crunch.key().as_ref()],
        bump,
    )]
    pub crunch_models: Account<'info, CrunchModels>,

    pub system_program: Program<'info, System>,
}

pub fn setup_crunch_models(ctx: Context<SetupCrunchModels>) -> Result<()> {
    let crunch_models_config = &mut ctx.accounts.crunch_models_config;
    crunch_models_config.bump = ctx.bumps.crunch_models_config;
    let crunch = &ctx.accounts.crunch;

    let crunch_models = &mut ctx.accounts.crunch_models;
    if !crunch_models.initialized {
        crunch_models.initialized = true;
        crunch_models.bump = ctx.bumps.crunch_models;
        crunch_models.crunch_id = crunch.key();
        crunch_models.models = Vec::new();
    }
    Ok(())
}
