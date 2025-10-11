use anchor_lang::prelude::*;

use crate::constants::{CHECKPOINT_SEED, COORDINATOR_SEED, CRUNCH_SEED, MAX_PRIZES_IN_BATCH};
use crate::state::{
    Checkpoint, CheckpointPrize, CheckpointStatus, Coordinator, CoordinatorState, Crunch,
};

use crate::errors::ErrorCode;

use super::checkpoint_util::CheckpointPrizeRequest;

#[derive(Accounts)]
#[instruction(crunch_name: String, checkpoint_index: u16)]
pub struct CheckpointAddPrizes<'info> {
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
        mut,
        seeds = [CHECKPOINT_SEED.as_bytes(), crunch.key().as_ref(), &checkpoint_index.to_le_bytes()],
        bump
    )]
    pub checkpoint: Account<'info, Checkpoint>,

    pub system_program: Program<'info, System>,
}

pub fn checkpoint_add_prizes(
    ctx: Context<CheckpointAddPrizes>,
    checkpoint_index: u16,
    prizes: Vec<CheckpointPrizeRequest>,
    is_last_batch: bool,
) -> Result<()> {
    // Validate the input
    require!(
        ctx.accounts.checkpoint.status != CheckpointStatus::LoadedPrizes,
        ErrorCode::PrizesAlreadyLoaded
    );
    require_gte!(
        MAX_PRIZES_IN_BATCH,
        prizes.len() as u8,
        ErrorCode::TooManyPrizes
    );
    require_gt!(prizes.len(), 0, ErrorCode::NoPrizes);

    // Validate ownership
    let coordinator = &ctx.accounts.coordinator;
    let crunch = &mut ctx.accounts.crunch;
    require_eq!(
        crunch.coordinator,
        coordinator.key(),
        ErrorCode::OnlyCrunchOwnerCanManagePayoutCheckpoint
    );

    require_eq!(
        checkpoint_index,
        crunch.last_checkpoint_index,
        ErrorCode::InvalidCheckpointIndex
    );

    let checkpoint = &mut ctx.accounts.checkpoint;

    checkpoint
        .prizes
        .extend(prizes.into_iter().map(|p| CheckpointPrize {
            prize: p.prize,
            cruncher_index: p.cruncher_index,
            claimed: false,
        }));

    if is_last_batch {
        checkpoint.status = CheckpointStatus::LoadedPrizes;
    }

    Ok(())
}
