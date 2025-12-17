use anchor_lang::prelude::*;
use shared::constants::COORDINATOR_CRUNCHES_SEED;
use shared::coordinator::CoordinatorCrunches;

use crate::constants::{
    ANCHOR_DISCRIMINATOR, CONFIG_SEED, COORDINATOR_SEED, MAX_COORDINATOR_NAME_LENGTH,
};
use crate::errors::ErrorCode;
use crate::state::{Coordinator, CoordinatorConfig, CoordinatorState};

#[derive(Accounts)]
#[instruction(name: String)]
pub struct RegisterCoordinator<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        init,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + Coordinator::INIT_SPACE,
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        init,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + CoordinatorCrunches::INIT_SPACE,
        seeds = [COORDINATOR_CRUNCHES_SEED.as_bytes(), coordinator.key().as_ref()],
        bump,
    )]
    pub coordinator_crunches: Account<'info, CoordinatorCrunches>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
    pub system_program: Program<'info, System>,
}

pub fn register_coordinator(ctx: Context<RegisterCoordinator>, name: String) -> Result<()> {
    //The coordinator can register itself, so there is no owner to be checked here
    require!(
        name.len() <= MAX_COORDINATOR_NAME_LENGTH as usize,
        ErrorCode::NameTooLong
    );

    let coordinator = &mut ctx.accounts.coordinator;
    coordinator.bump = ctx.bumps.coordinator;
    coordinator.name = name;
    coordinator.state = CoordinatorState::Pending;
    coordinator.owner = ctx.accounts.signer.key();

    let coordinator_crunches = &mut ctx.accounts.coordinator_crunches;
    coordinator_crunches.coordinator = coordinator.key();
    coordinator_crunches.crunches = Vec::new();
    coordinator_crunches.bump = ctx.bumps.coordinator_crunches;
    Ok(())
}
