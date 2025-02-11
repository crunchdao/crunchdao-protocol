use anchor_lang::prelude::*;

use crate::state::{Coordinator, CoordinatorState, CoordinatorConfig};
use crate::constants::{COORDINATOR_SEED, CONFIG_SEED};

#[derive(Accounts)]
#[instruction(name: String)]
pub struct RegisterCoordinator<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        init, 
        payer = signer, 
        space = 8 + Coordinator::INIT_SPACE,
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()], //TODO: maybe change this to a wallet address they can provide
        bump,
    )]
    pub coordinator: Account<'info, Coordinator>,
    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
    pub system_program: Program<'info, System>,
}


pub fn register_coordinator(ctx: Context<RegisterCoordinator>, name: String) -> Result<()> {
    //The coordinator can register itself, so there is no owner to be checked here
    let coordinator = &mut ctx.accounts.coordinator;
    coordinator.bump = ctx.bumps.coordinator;
    coordinator.name = name;
    coordinator.state = CoordinatorState::Pending;
    coordinator.description = "Default description".to_string();
    coordinator.authority = ctx.accounts.config.coordinator_admin_authority.key(); 
    Ok(())
}