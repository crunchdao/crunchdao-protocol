use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, CRUNCH_MODELS_SEED, CRUNCH_SEED};
use crate::errors::ErrorCode;
use crate::state::{CoordinatorConfig, Crunch, CrunchModels};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct CompactUnusedCrunchers<'info> {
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
        seeds = [CRUNCH_MODELS_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_models.bump,
    )]
    pub crunch_models: Account<'info, CrunchModels>,
}

/// This instruction is retained for backwards compatibility but no longer performs any action.
/// Cruncher indexing is now derived from `CheckpointClaimRecord` accounts and cannot be compacted
/// without additional context.
pub fn compact_unused_crunchers(
    _ctx: Context<CompactUnusedCrunchers>,
    _crunch_name: String,
) -> Result<()> {
    msg!("compact_unused_crunchers is deprecated and now a no-op");
    Ok(())
}
