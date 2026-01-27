use crate::{
    constants::CRUNCH_MODEL_POOL_SEED, state::CrunchModelPool,
    utils::utils::require_crunch_from_coordinator,
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct CrunchModelAdvance<'info> {
    /// The coordinator creating the emission checkpoint (must be a signer)
    pub coordinator: Signer<'info>,

    /// CHECK: Manual deserialization to extract and verify coordinator field
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_model_pool.bump,
    )]
    pub crunch_model_pool: Account<'info, CrunchModelPool>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CruncherModelAdvanceRequest {
    pub model: Pubkey,
    pub model_shard_index: u8,
    pub corr: u64,
    pub mmc: u64,
}

pub fn crunch_model_advance(
    ctx: Context<CrunchModelAdvance>,
    _crunch_model_input: Vec<CruncherModelAdvanceRequest>,
) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.coordinator.key())?;

    let crunch_model_pool = &ctx.accounts.crunch_model_pool;
    let last_updated_epoch = crunch_model_pool.last_updated_epoch;

    msg!(
        "Crunch model advanced for cruncn {}, advance last updated {}",
        &ctx.accounts.crunch.key,
        last_updated_epoch
    );

    Ok(())
}
