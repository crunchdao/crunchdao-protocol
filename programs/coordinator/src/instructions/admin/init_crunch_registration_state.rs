use anchor_lang::prelude::*;

use crate::{
    constants::{ANCHOR_DISCRIMINATOR, CONFIG_SEED, CRUNCH_REGISTRATION_STATE_SEED, CRUNCH_SEED},
    errors::ErrorCode,
    state::{CoordinatorConfig, Crunch, CrunchRegistrationState},
};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct InitCrunchRegistrationState<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = coordinator_config.bump,
        constraint = coordinator_config.coordinator_admin_authority == signer.key() @ ErrorCode::OnlyAdminAllowed,
    )]
    pub coordinator_config: Account<'info, CoordinatorConfig>,

    #[account(
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
    )]
    pub crunch: Account<'info, Crunch>,

    #[account(
        init_if_needed,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + CrunchRegistrationState::INIT_SPACE,
        seeds = [CRUNCH_REGISTRATION_STATE_SEED.as_bytes(), crunch.key().as_ref()],
        bump,
    )]
    pub crunch_registration_state: Account<'info, CrunchRegistrationState>,

    pub system_program: Program<'info, System>,
}

pub fn init_crunch_registration_state(
    ctx: Context<InitCrunchRegistrationState>,
    _crunch_name: String,
    next_index: u16,
) -> Result<()> {
    let crunch = &ctx.accounts.crunch;
    let crunch_registration_state = &mut ctx.accounts.crunch_registration_state;

    crunch_registration_state.bump = ctx.bumps.crunch_registration_state;
    crunch_registration_state.crunch = crunch.key();
    crunch_registration_state.next_index = next_index;

    Ok(())
}
