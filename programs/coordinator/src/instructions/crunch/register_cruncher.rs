use anchor_lang::prelude::*;

use crate::constants::SMP_HOTKEY;
use crate::errors::ErrorCode;
use crate::state::SmpHotkey;
use crate::{
    constants::{
        ANCHOR_DISCRIMINATOR, CHECKPOINT_CLAIM_RECORD_SEED, CRUNCHER_SEED,
        CRUNCH_REGISTRATION_STATE_SEED, CRUNCH_SEED, MAX_CRUNCHER_NAME_LENGTH,
    },
    state::{CheckpointClaimRecord, CrunchRegistrationState, CrunchState},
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
        space = ANCHOR_DISCRIMINATOR + CheckpointClaimRecord::INIT_SPACE,
        seeds = [CHECKPOINT_CLAIM_RECORD_SEED.as_bytes(), crunch.key().as_ref(), cruncher.key().as_ref()],
        bump,
    )]
    pub payout_claim_record: Account<'info, CheckpointClaimRecord>,

    #[account(
        init_if_needed,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + CrunchRegistrationState::INIT_SPACE,
        seeds = [CRUNCH_REGISTRATION_STATE_SEED.as_bytes(), crunch.key().as_ref()],
        bump,
    )]
    pub crunch_registration_state: Account<'info, CrunchRegistrationState>,

    #[account(
        init_if_needed,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + SmpHotkey::INIT_SPACE,
        seeds = [SMP_HOTKEY.as_bytes(), signer.key().as_ref()],
        bump,
    )]
    pub smp_hotkey: Account<'info, SmpHotkey>,

    #[account(mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
        constraint = crunch.state == CrunchState::Started @ ErrorCode::CrunchMustBeStarted
    )]
    pub crunch: Account<'info, Crunch>,

    pub system_program: Program<'info, System>,
}

pub fn register_cruncher(
    ctx: Context<RegisterCruncher>,
    name: String,
    hotkey: Pubkey,
) -> Result<()> {
    require!(
        name.len() <= MAX_CRUNCHER_NAME_LENGTH as usize,
        ErrorCode::NameTooLong
    );

    let cruncher = &mut ctx.accounts.cruncher;
    let crunch = &mut ctx.accounts.crunch;
    let crunch_registration_state = &mut ctx.accounts.crunch_registration_state;

    if crunch_registration_state.crunch == Pubkey::default() {
        crunch_registration_state.bump = ctx.bumps.crunch_registration_state;
        crunch_registration_state.crunch = crunch.key();
        crunch_registration_state.next_index = 0;
    }

    let payout_claim_record = &mut ctx.accounts.payout_claim_record;
    if payout_claim_record.crunch == Pubkey::default() {
        msg!(
            "Registered Cruncher with crunch: {} at index {}",
            crunch.name,
            crunch_registration_state.next_index
        );
        payout_claim_record.bump = ctx.bumps.payout_claim_record;
        payout_claim_record.crunch = crunch.key();
        payout_claim_record.cruncher_index = crunch_registration_state.next_index;
        payout_claim_record.checkpoint_index = crunch.last_checkpoint_index;

        crunch_registration_state.next_index =
            crunch_registration_state.next_index.checked_add(1).unwrap();
    }

    require!(hotkey != Pubkey::default(), ErrorCode::InvalidHotkey);

    let smp_hotkey_account = &mut ctx.accounts.smp_hotkey;
    if smp_hotkey_account.owner == Pubkey::default() {
        smp_hotkey_account.owner = ctx.accounts.signer.key();
        smp_hotkey_account.hotkey = hotkey;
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
