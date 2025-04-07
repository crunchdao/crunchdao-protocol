

use anchor_lang::prelude::*;

use crate::constants::{ANCHOR_DISCRIMINATOR, CHECKPOINT_SEED, COORDINATOR_SEED, CRUNCH_SEED, MAX_PRIZES_IN_BATCH};
use crate::state::{CheckpointStatus, Coordinator, CoordinatorState, Crunch, Checkpoint, CheckpointPrize};

use crate::errors::ErrorCode;

use super::checkpoint_util::CheckpointPrizeRequest;


#[derive(Accounts)]
#[instruction(crunch_name: String, checkpoint_index: String)]
pub struct CheckpointInitialize<'info> {

    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut, 
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()], 
        bump = crunch.bump,
        has_one = coordinator
    )]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ ErrorCode::OnlyApprovedCoordinatorsAllowed
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        init, 
        payer = signer, 
        space = ANCHOR_DISCRIMINATOR + Checkpoint::INIT_SPACE,
        seeds = [CHECKPOINT_SEED.as_bytes(), crunch.key().as_ref(), checkpoint_index.as_bytes()],
        bump
    )]
    pub checkpoint: Account<'info, Checkpoint>,

    pub system_program: Program<'info, System>,
}

pub fn checkpoint_initialize(ctx: Context<CheckpointInitialize>, checkpoint_index: String, prizes: Vec<CheckpointPrizeRequest>, is_last_batch: bool) -> Result<()> {
    
    // Validate the input
    require!(ctx.accounts.checkpoint.status != CheckpointStatus::LoadedPrizes, ErrorCode::PrizesAlreadyLoaded);
    require_gte!(MAX_PRIZES_IN_BATCH, prizes.len() as u8, ErrorCode::TooManyPrizes);
    require_gt!(prizes.len(), 0, ErrorCode::NoPrizes);

    let crunch = &mut ctx.accounts.crunch;
    let current_index = checkpoint_index.parse::<u16>().unwrap();
    let coordinator = & ctx.accounts.coordinator;
    let checkpoint = &mut ctx.accounts.checkpoint;

    crunch.last_checkpoint_index = current_index;

    checkpoint.bump = ctx.bumps.checkpoint;
    checkpoint.status = if is_last_batch {
        CheckpointStatus::LoadedPrizes
    } else {
        CheckpointStatus::LoadingPrizes
    };
    checkpoint.coordinator = coordinator.key();
    checkpoint.crunch = crunch.key();
    checkpoint.timestamp = Clock::get()?.unix_timestamp;
    checkpoint.index = current_index;
    checkpoint.prizes = prizes.into_iter().map(|p| CheckpointPrize{
        prize: p.prize,
        cruncher_index: p.cruncher_index
    }).collect();
    Ok(())
}
