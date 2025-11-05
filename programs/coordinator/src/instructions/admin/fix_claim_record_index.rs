use anchor_lang::prelude::*;

use crate::constants::{CHECKPOINT_CLAIM_RECORD_SEED, CONFIG_SEED, CRUNCH_SEED};
use crate::errors::ErrorCode;
use crate::state::{CheckpointClaimRecord, CoordinatorConfig, Crunch};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct FixClaimRecordIndex<'info> {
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
        mut,
        seeds = [
            CHECKPOINT_CLAIM_RECORD_SEED.as_bytes(),
            crunch.key().as_ref(),
            cruncher.key().as_ref()
        ],
        bump = claim_record.bump,
        constraint = claim_record.crunch == crunch.key() @ ErrorCode::InvalidClaimRecord,
    )]
    pub claim_record: Account<'info, CheckpointClaimRecord>,

    /// CHECK: The cruncher address to fix - must exist in crunch.crunchers
    pub cruncher: UncheckedAccount<'info>,
}

pub fn fix_claim_record_index(
    ctx: Context<FixClaimRecordIndex>,
    _crunch_name: String,
) -> Result<()> {
    let crunch = &ctx.accounts.crunch;
    let claim_record = &mut ctx.accounts.claim_record;
    let cruncher = ctx.accounts.cruncher.key();

    // Find the cruncher in the crunch.crunchers list
    let correct_index = crunch
        .crunchers
        .iter()
        .position(|c| c == &cruncher)
        .ok_or(ErrorCode::CruncherNotFound)?;

    // Convert to u16 safely
    let correct_index_u16 = u16::try_from(correct_index)
        .map_err(|_| ErrorCode::IndexOverflow)?;

    msg!(
        "Fixing cruncher index for {:?}: {} -> {}",
        cruncher,
        claim_record.cruncher_index,
        correct_index_u16
    );

    // Update the cruncher_index in the claim record
    claim_record.cruncher_index = correct_index_u16;

    Ok(())
}
