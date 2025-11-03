use crate::errors::ErrorCode;
use crate::{
    constants::{
        ANCHOR_DISCRIMINATOR, CRUNCHER_REGISTRATIONS_SEED, CRUNCH_SEED,
        MAX_CRUNCH_REGISTRATIONS_PER_CRUNCHER,
    },
    state::{Crunch, Cruncher, CruncherRegistrations},
};
use anchor_lang::prelude::*;

use crate::state::CrunchRegistration;

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct BackfillCruncherRegistration<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
        constraint = crunch.coordinator == signer.key() @ ErrorCode::OnlyAdminAllowed,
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

    pub system_program: Program<'info, System>,
}

pub fn backfill_cruncher_registration(
    ctx: Context<BackfillCruncherRegistration>,
    _crunch_name: String,
) -> Result<()> {
    let crunch = &ctx.accounts.crunch;
    let cruncher = &ctx.accounts.cruncher;
    let cruncher_registrations = &mut ctx.accounts.cruncher_registrations;

    let index = crunch
        .crunchers
        .iter()
        .position(|registered_cruncher| *registered_cruncher == cruncher.key())
        .ok_or(ErrorCode::CruncherNotRegisteredForCrunch)?;

    if cruncher_registrations.cruncher == Pubkey::default() {
        cruncher_registrations.bump = ctx.bumps.cruncher_registrations;
        cruncher_registrations.cruncher = cruncher.key();
    }

    let already_registered = cruncher_registrations
        .registrations
        .iter()
        .any(|registration| registration.crunch == crunch.key());

    if already_registered {
        return Ok(());
    }

    if cruncher_registrations.registrations.len() >= MAX_CRUNCH_REGISTRATIONS_PER_CRUNCHER.into() {
        return Err(ErrorCode::CruncherHasTooManyCrunches.into());
    }

    cruncher_registrations
        .registrations
        .push(CrunchRegistration {
            crunch: crunch.key(),
            index: index as u16,
        });

    Ok(())
}
