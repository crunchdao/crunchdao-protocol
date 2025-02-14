

use anchor_lang::prelude::*;

use crate::constants::{ANCHOR_DISCRIMINATOR, COORDINATOR_SEED, PAYOUT_CHECKPOINT_SEED};
use crate::state::{CheckpointStatus, Coordinator, Crunch, PayoutCheckpoint};
use crate::errors::ErrorCode;


#[derive(Accounts)]
pub struct PayoutCheckpointBase<'info> {

    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump
    )]
    pub coordinator: Account<'info, Coordinator>,

    
    #[account(
        init, 
        payer = signer, 
        space = ANCHOR_DISCRIMINATOR + PayoutCheckpoint::INIT_SPACE,
        seeds = [PAYOUT_CHECKPOINT_SEED.as_bytes(), crunch.key().as_ref(), "0".as_bytes()],
        bump,
    )]
    pub checkpoint: Account<'info, PayoutCheckpoint>,

    pub system_program: Program<'info, System>,
}


pub fn payout_checkpoint_base(ctx: Context<PayoutCheckpointBase>) -> Result<()> {
    
    let coordinator = & ctx.accounts.coordinator;
    let crunch = &mut ctx.accounts.crunch;
    require_eq!(crunch.owner, coordinator.key(), ErrorCode::OnlyCrunchOwnerCanManagePayoutCheckpoint);
    
    let checkpoint = &mut ctx.accounts.checkpoint;  
    checkpoint.bump = ctx.bumps.checkpoint;
    checkpoint.owner = coordinator.key();
    checkpoint.index = 0;
    checkpoint.start_timestamp = 0;
    checkpoint.end_timestamp = 0;
    checkpoint.status = CheckpointStatus::Finished;
    Ok(())
}
