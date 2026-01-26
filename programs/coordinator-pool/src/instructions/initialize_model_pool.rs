use crate::state::{
    CrunchModelPoolBig, CrunchModelPoolError, CrunchModelPoolMedium, CrunchModelPoolSmall, PoolSize,
};
use anchor_lang::prelude::*;

// We keep three separate contexts but in one file for organization
// Client chooses which one to call based on desired pool size

#[derive(Accounts)]
pub struct InitializeSmallModelPool<'info> {
    #[account(
        init,
        payer = payer,
        space = CrunchModelPoolSmall::SIZE,
        seeds = [b"model-pool", crunch.key().as_ref(), &[PoolSize::Small.as_seed()]],
        bump
    )]
    pub pool: AccountLoader<'info, CrunchModelPoolSmall>,

    /// CHECK: The crunch this pool belongs to. Used for PDA derivation.
    pub crunch: AccountInfo<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct InitializeMediumModelPool<'info> {
    #[account(
        init,
        payer = payer,
        space = CrunchModelPoolMedium::SIZE,
        seeds = [b"model-pool", crunch.key().as_ref(), &[PoolSize::Medium.as_seed()]],
        bump
    )]
    pub pool: AccountLoader<'info, CrunchModelPoolMedium>,

    /// CHECK: The crunch this pool belongs to. Used for PDA derivation.
    pub crunch: AccountInfo<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct InitializeBigModelPool<'info> {
    #[account(
        init,
        payer = payer,
        space = CrunchModelPoolBig::SIZE,
        seeds = [b"model-pool", crunch.key().as_ref(), &[PoolSize::Big.as_seed()]],
        bump
    )]
    pub pool: AccountLoader<'info, CrunchModelPoolBig>,

    /// CHECK: The crunch this pool belongs to. Used for PDA derivation.
    pub crunch: AccountInfo<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn initialize_small_model_pool(
    ctx: Context<InitializeSmallModelPool>,
    staking_threshold: u64,
    c_fac: u64,
    mm_fuc: u64,
) -> Result<()> {
    let pool = &mut ctx.accounts.pool.load_init()?;
    pool.initialize(ctx.accounts.crunch.key(), staking_threshold, c_fac, mm_fuc);

    msg!(
        "Initialized small model pool (capacity: {}) for crunch: {}",
        CrunchModelPoolSmall::MAX_MODELS,
        ctx.accounts.crunch.key()
    );

    Ok(())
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
        ctx.accounts.crunch.key()
    );

    Ok(())
}

pub fn initialize_big_model_pool(
    ctx: Context<InitializeBigModelPool>,
    staking_threshold: u64,
    c_fac: u64,
    mm_fuc: u64,
) -> Result<()> {
    let pool = &mut ctx.accounts.pool.load_init()?;
    pool.initialize(ctx.accounts.crunch.key(), staking_threshold, c_fac, mm_fuc);

    msg!(
        "Initialized big model pool (capacity: {}) for crunch: {}",
        CrunchModelPoolBig::MAX_MODELS,
        ctx.accounts.crunch.key()
    );

    Ok(())
}
