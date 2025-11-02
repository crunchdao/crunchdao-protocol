use crate::errors::ErrorCode;
use crate::{
    constants::{
        ANCHOR_DISCRIMINATOR, CRUNCHER_REGISTRATIONS_SEED, CRUNCH_REGISTRATION_STATE_SEED,
        CRUNCH_SEED, MAX_CRUNCH_REGISTRATIONS_PER_CRUNCHER,
    },
    state::{Crunch, CrunchRegistrationState, Cruncher, CruncherRegistrations},
};
use anchor_lang::prelude::*;

use crate::state::CrunchRegistration;

#[derive(Accounts)]
#[instruction(crunch_name: String, index: u16, force: bool)]
pub struct BackfillCruncherRegistration<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
    )]
    pub crunch: Account<'info, Crunch>,

    #[account(
        constraint = cruncher.initialized @ ErrorCode::CruncherNotRegisteredForCrunch
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account(
        init_if_needed,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + CruncherRegistrations::INIT_SPACE,
        seeds = [CRUNCHER_REGISTRATIONS_SEED.as_bytes(), cruncher.key().as_ref()],
        bump,
    )]
    pub cruncher_registrations: Account<'info, CruncherRegistrations>,

    #[account(
        mut,
        init_if_needed,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + CrunchRegistrationState::INIT_SPACE,
        seeds = [CRUNCH_REGISTRATION_STATE_SEED.as_bytes(), crunch.key().as_ref()],
        bump,
    )]
    pub crunch_registration_state: Account<'info, CrunchRegistrationState>,

    pub system_program: Program<'info, System>,
}

pub fn backfill_cruncher_registration(
    ctx: Context<BackfillCruncherRegistration>,
    _crunch_name: String,
    index: u16,
    force: bool,
) -> Result<()> {
    let cruncher = &ctx.accounts.cruncher;
    let cruncher_registrations = &mut ctx.accounts.cruncher_registrations;
    let crunch_registration_state = &mut ctx.accounts.crunch_registration_state;
    let crunch = &ctx.accounts.crunch;

    if cruncher_registrations.cruncher == Pubkey::default() {
        cruncher_registrations.bump = ctx.bumps.cruncher_registrations;
        cruncher_registrations.cruncher = cruncher.key();
    }

    if crunch_registration_state.crunch == Pubkey::default() {
        crunch_registration_state.bump = ctx.bumps.crunch_registration_state;
        crunch_registration_state.crunch = crunch.key();
        crunch_registration_state.next_index = 0;
    }

    let already_registered = cruncher_registrations
        .registrations
        .iter()
        .position(|registration| registration.crunch == crunch.key());
    let registration_index = already_registered;

    if registration_index.is_some() && !force {
        return Ok(());
    }

    if registration_index.is_none()
        && cruncher_registrations.registrations.len()
            >= MAX_CRUNCH_REGISTRATIONS_PER_CRUNCHER.into()
    {
        return Err(ErrorCode::CruncherHasTooManyCrunches.into());
    }

    if let Some(idx) = registration_index {
        let entry = &mut cruncher_registrations.registrations[idx];
        entry.index = index;
    } else {
        cruncher_registrations
            .registrations
            .push(CrunchRegistration {
                crunch: crunch.key(),
                index,
            });
    }

    if crunch_registration_state.next_index <= index {
        crunch_registration_state.next_index = index
            .checked_add(1)
            .ok_or(ErrorCode::CruncherHasTooManyCrunches)?;
    }

    Ok(())
}
