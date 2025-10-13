use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::coordinator_pool::CoordinatorPoolConfig;
use crate::state::season::Seasons;
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct InitialiseSeasons<'info> {
    #[account(
        mut,
        constraint = signer.key() == pool_config.reward_program_authority @ CoordinatorPoolError::StakingAdminAuthorityRequired
    )]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        init,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + Seasons::INIT_SPACE,
        seeds = [SEASONS_SEED.as_bytes()],
        bump
    )]
    pub seasons: Account<'info, Seasons>,

    pub system_program: Program<'info, System>,
}

pub fn initialise_seasons(ctx: Context<InitialiseSeasons>) -> Result<()> {
    let seasons = &mut ctx.accounts.seasons;
    seasons.bump = ctx.bumps.seasons;
    seasons.seasons = Vec::new();

    msg!("Initialized seasons account");

    Ok(())
}
