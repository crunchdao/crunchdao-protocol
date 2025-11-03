use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, CRUNCH_MODELS_SEED, CRUNCH_SEED};
use crate::errors::ErrorCode;
use crate::state::{CoordinatorConfig, Crunch, CrunchModels};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct PurgeUnusedCrunchers<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = coordinator_config.bump,
        constraint = coordinator_config.coordinator_admin_authority == signer.key() @ ErrorCode::OnlyAdminAllowed,
    )]
    pub coordinator_config: Account<'info, CoordinatorConfig>,

    #[account(
        mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
    )]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [CRUNCH_MODELS_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_models.bump,
    )]
    pub crunch_models: Account<'info, CrunchModels>,
}

pub fn purge_unused_crunchers(
    ctx: Context<PurgeUnusedCrunchers>,
    _crunch_name: String,
) -> Result<()> {
    let crunch = &mut ctx.accounts.crunch;
    let crunch_models = &ctx.accounts.crunch_models;

    let highest_used_index = crunch_models
        .models
        .iter()
        .map(|model| model.cruncher_index as usize)
        .max();

    //retained len here is highest used index + 1
    //truncate will keep the first retained_len elements and remove the rest
    //it unwraps to 0 if there are no used indices, which we will not hit for birdgame
    //since there are models
    let retained_len = highest_used_index
        .map(|idx| idx.saturating_add(1))
        .unwrap_or(0);

    if retained_len < crunch.crunchers.len() {
        crunch.crunchers.truncate(retained_len);
    }

    Ok(())
}
