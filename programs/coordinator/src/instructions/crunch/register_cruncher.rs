
use anchor_lang::prelude::*;

use crate::{constants::{ANCHOR_DISCRIMINATOR, CHECKPOINT_CLAIM_RECORD_SEED, CRUNCHER_SEED, CRUNCH_SEED, MAX_CRUNCHER_NAME_LENGTH}, state::{CheckpointClaimRecord, CrunchState}, Crunch, Cruncher};
use crate::errors::ErrorCode;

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

pub fn register_cruncher(ctx: Context<RegisterCruncher>,  name: String) -> Result<()> {
    require!(name.len() <= MAX_CRUNCHER_NAME_LENGTH as usize, ErrorCode::NameTooLong);

    let cruncher = &mut ctx.accounts.cruncher;
    let crunch = &mut ctx.accounts.crunch;
    
    if !crunch.crunchers.contains(&cruncher.key()) {
        crunch.crunchers.push(cruncher.key());
        msg!("Registered Cruncher with crunch: {}", crunch.name);

        // SECURITY VULNERABILITY - HIGH: Integer Conversion Risk
        // ATTACK VECTOR: If crunch.crunchers.len() overflows u16 when cast to u16,
        // this could cause index mismatches and registration failures.
        // REMEDY: Add bounds checking before casting:
        // require!(crunch.crunchers.len() <= u16::MAX as usize, ErrorCode::TooManyCrunchers);
        
        let index_of_cruncher = crunch.crunchers.len() - 1;

        let payout_claim_record = &mut ctx.accounts.payout_claim_record;
        payout_claim_record.bump = ctx.bumps.payout_claim_record;
        payout_claim_record.crunch = crunch.key();
        payout_claim_record.cruncher_index = index_of_cruncher as u16;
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
