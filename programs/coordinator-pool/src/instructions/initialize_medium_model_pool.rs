use crate::state::CrunchModelPoolMedium;
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct InitializeMediumModelPool<'info> {
    #[account(
        init,
        payer = payer,
        space = CrunchModelPoolMedium::SIZE,
        seeds = [b"model-pool", crunch.key().as_ref()],
        bump
    )]
    pub pool: AccountLoader<'info, CrunchModelPoolMedium>,

    /// CHECK: The crunch this pool belongs to. Used only for PDA derivation.
    pub crunch: AccountInfo<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn initialize_medium_model_pool(
    ctx: Context<InitializeMediumModelPool>,
    staking_threshold: u64,
    c_fac: u64,
    mm_fuc: u64,
) -> Result<()> {
    let pool = &mut ctx.accounts.pool.load_init()?;

    pool.initialize(ctx.accounts.crunch.key(), staking_threshold, c_fac, mm_fuc);

    msg!(
        "Initialized medium model pool (capacity: {}) for crunch: {}",
        CrunchModelPoolMedium::MAX_MODELS,
        pool.crunch
    );

    Ok(())
}
