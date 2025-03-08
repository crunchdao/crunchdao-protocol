use anchor_lang::prelude::*;

use crate::state::{Coordinator, CoordinatorState, CoordinatorConfig};
use crate::constants::{ANCHOR_DISCRIMINATOR, CONFIG_SEED, COORDINATOR_SEED, MAX_COORDINATOR_NAME_LENGTH};
use crate::errors::ErrorCode;
#[derive(Accounts)]
#[instruction(name: String)]
pub struct RegisterCoordinator<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub authority: Signer<'info>,
    
    #[account(
        init, 
        payer = authority, 
        space = ANCHOR_DISCRIMINATOR + Coordinator::INIT_SPACE,
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()], 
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
    require!(name.len() <= MAX_COORDINATOR_NAME_LENGTH as usize, ErrorCode::NameTooLong);
    
    let coordinator = &mut ctx.accounts.coordinator;
    coordinator.bump = ctx.bumps.coordinator;
    coordinator.name = name;
    coordinator.state = CoordinatorState::Pending;
    coordinator.owner = ctx.accounts.signer.key(); 
    Ok(())
}