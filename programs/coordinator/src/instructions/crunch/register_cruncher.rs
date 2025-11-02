use anchor_lang::prelude::*;

use crate::errors::ErrorCode;
use crate::{
    constants::{
        ANCHOR_DISCRIMINATOR, CHECKPOINT_CLAIM_RECORD_SEED, CRUNCHER_REGISTRATIONS_SEED,
        CRUNCHER_SEED, CRUNCH_REGISTRATION_STATE_SEED, CRUNCH_SEED, MAX_CRUNCHER_NAME_LENGTH,
        MAX_CRUNCH_REGISTRATIONS_PER_CRUNCHER,
    },
    state::{
        CheckpointClaimRecord, CrunchRegistration, CrunchRegistrationState, CrunchState,
        CruncherRegistrations,
    },
    Crunch, Cruncher,
};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct RegisterCruncher<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        init_if_needed,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + Cruncher::INIT_SPACE,
        seeds = [CRUNCHER_SEED.as_bytes(), signer.key().as_ref()],
        bump,
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account(
        init_if_needed,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + CruncherRegistrations::INIT_SPACE,
        seeds = [CRUNCHER_REGISTRATIONS_SEED.as_bytes(), cruncher.key().as_ref()],
        bump,
    )]
    pub cruncher_registrations: Account<'info, CruncherRegistrations>,

    #[account(
        init_if_needed,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + CrunchRegistrationState::INIT_SPACE,
        seeds = [CRUNCH_REGISTRATION_STATE_SEED.as_bytes(), crunch.key().as_ref()],
        bump,
    )]
    pub crunch_registration_state: Account<'info, CrunchRegistrationState>,

    #[account(
        init,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + CheckpointClaimRecord::INIT_SPACE,
        seeds = [CHECKPOINT_CLAIM_RECORD_SEED.as_bytes(), crunch.key().as_ref(), cruncher.key().as_ref()],
        bump,
    )]
    pub payout_claim_record: Account<'info, CheckpointClaimRecord>,

    #[account(mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
        constraint = crunch.state == CrunchState::Started @ ErrorCode::CrunchMustBeStarted
    )]
    pub crunch: Account<'info, Crunch>,

    pub system_program: Program<'info, System>,
}

pub fn register_cruncher(ctx: Context<RegisterCruncher>, name: String) -> Result<()> {
    require!(
        name.len() <= MAX_CRUNCHER_NAME_LENGTH as usize,
        ErrorCode::NameTooLong
    );

    let cruncher = &mut ctx.accounts.cruncher;
    let cruncher_registrations = &mut ctx.accounts.cruncher_registrations;
    let crunch_registration_state = &mut ctx.accounts.crunch_registration_state;
    let crunch = &mut ctx.accounts.crunch;

    if cruncher_registrations.cruncher == Pubkey::default() {
        cruncher_registrations.bump = ctx.bumps.cruncher_registrations;
        cruncher_registrations.cruncher = cruncher.key();
    }

    if crunch_registration_state.crunch == Pubkey::default() {
        crunch_registration_state.bump = ctx.bumps.crunch_registration_state;
        crunch_registration_state.crunch = crunch.key();
        crunch_registration_state.next_index = 0;
    }

    let existing_registration = cruncher_registrations
        .registrations
        .iter()
        .find(|registration| registration.crunch == crunch.key())
        .cloned();

    if existing_registration.is_none() {
        msg!("Registered Cruncher with crunch: {}", crunch.name);

        if cruncher_registrations.registrations.len()
            >= MAX_CRUNCH_REGISTRATIONS_PER_CRUNCHER.into()
        {
            return Err(ErrorCode::CruncherHasTooManyCrunches.into());
        }

        let index_of_cruncher = crunch_registration_state.next_index;
        crunch_registration_state.next_index = crunch_registration_state
            .next_index
            .checked_add(1)
            .ok_or(ErrorCode::CruncherHasTooManyCrunches)?;

        cruncher_registrations
            .registrations
            .push(CrunchRegistration {
                crunch: crunch.key(),
                index: index_of_cruncher,
            });

        let payout_claim_record = &mut ctx.accounts.payout_claim_record;
        payout_claim_record.bump = ctx.bumps.payout_claim_record;
        payout_claim_record.crunch = crunch.key();
        payout_claim_record.cruncher_index = index_of_cruncher;
        payout_claim_record.checkpoint_index = crunch.last_checkpoint_index;
    }

    if !cruncher.initialized {
        cruncher.bump = ctx.bumps.cruncher;
        cruncher.name = name;
        cruncher.owner = ctx.accounts.signer.key();
        cruncher.wallet = ctx.accounts.signer.key();
        cruncher.initialized = true;
        msg!("Created: {}", cruncher.name);
    }
    Ok(())
}
