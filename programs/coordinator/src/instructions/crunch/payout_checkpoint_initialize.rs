

use anchor_lang::prelude::*;

use crate::constants::{ANCHOR_DISCRIMINATOR, COORDINATOR_SEED, CRUNCH_SEED, MAX_EXTERNAL_ID_LENGTH, PAYOUT_CHECKPOINT_SEED};
use crate::state::{CheckpointStatus, Coordinator, CoordinatorState, Crunch, PayoutCheckpoint, PayoutCheckpointPrize, MAX_PRIZES};

use crate::errors::ErrorCode;


#[derive(Accounts)]
#[instruction(crunch_name: String, checkpoint_index: String)]
pub struct PayoutCheckpointInitialize<'info> {

    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut, 
        seeds = [CRUNCH_SEED.as_bytes(), coordinator.key().as_ref(), crunch_name.as_bytes()], 
        bump = crunch.bump)]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ ErrorCode::OnlyApprovedCoordinatorsAllowed
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account()]
    pub previous_checkpoint: Account<'info, PayoutCheckpoint>,

    #[account(
        init, 
        payer = signer, 
        space = ANCHOR_DISCRIMINATOR + PayoutCheckpoint::INIT_SPACE,
        seeds = [PAYOUT_CHECKPOINT_SEED.as_bytes(), crunch.key().as_ref(), checkpoint_index.as_bytes()],
        bump
    )]
    pub checkpoint: Account<'info, PayoutCheckpoint>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CheckpointPrizeRequest {
    pub prize: u64,
    pub model: Pubkey,
    pub external_id: String,
}

pub fn payout_checkpoint_initialize(ctx: Context<PayoutCheckpointInitialize>, checkpoint_index: String, start: u64, end: u64, prizes: Vec<CheckpointPrizeRequest>) -> Result<()> {
    
    // Validate the input
    require!(prizes.len() < MAX_PRIZES as usize, ErrorCode::TooManyPrizes);
    require!(start < end, ErrorCode::InvalidCheckpointInterval);
    require!(prizes.iter().all(|p| p.external_id.len() <= MAX_EXTERNAL_ID_LENGTH as usize), ErrorCode::ExternalIdTooLong);

    // Validate ownership
    let coordinator = & ctx.accounts.coordinator;
    let crunch = &mut ctx.accounts.crunch;
    require_eq!(crunch.owner, coordinator.key(), ErrorCode::OnlyCrunchOwnerCanManagePayoutCheckpoint);
    
    // Validate the previous checkpoint
    let previous_checkpoint = &ctx.accounts.previous_checkpoint;
    require_eq!(previous_checkpoint.crunch, crunch.key(), ErrorCode::InvalidCheckpointCrunch);
    
    let current_index = checkpoint_index.parse::<u16>().unwrap();
    let previous_index = previous_checkpoint.index;
    require!(current_index == previous_index + 1, ErrorCode::InvalidPreviousCheckpointIndex);

    if previous_checkpoint.status != CheckpointStatus::Finished {
        return Err(ErrorCode::PreviousCheckpointNotFinished.into());
    }

    crunch.last_payout_checkpoint_index = checkpoint_index.parse::<u16>().unwrap();

    let checkpoint = &mut ctx.accounts.checkpoint;
    
    checkpoint.bump = ctx.bumps.checkpoint;
    checkpoint.owner = coordinator.key();
    checkpoint.crunch = crunch.key();
    checkpoint.start_timestamp = start;
    checkpoint.end_timestamp = end;
    checkpoint.index = current_index;
    checkpoint.prizes = prizes.into_iter().map(|p| PayoutCheckpointPrize{
        prize: p.prize,
        model: p.model,
        external_id: p.external_id,
        processed: false
    }).collect();
    Ok(())
}
