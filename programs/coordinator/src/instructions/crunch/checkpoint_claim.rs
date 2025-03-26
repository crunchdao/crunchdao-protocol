

use anchor_lang::prelude::*;

use crate::constants::{CRUNCHER_SEED, PAYOUT_CHECKPOINT_CLAIM_RECORD_SEED, PAYOUT_CHECKPOINT_SEED};
use crate::state::{ Crunch, Cruncher, Checkpoint,  CheckpointClaimRecord};

use crate::errors::ErrorCode;


#[derive(Accounts)]
#[instruction(checkpoint_id: String)]
pub struct CheckpointClaim<'info> {

    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [CRUNCHER_SEED.as_bytes(), signer.key().as_ref()],
        bump = cruncher.bump,
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account( 
        seeds = [PAYOUT_CHECKPOINT_SEED.as_bytes(), crunch.key().as_ref(), checkpoint_id.as_bytes()],
        bump = checkpoint.bump,
        has_one = crunch)]
    pub checkpoint: Account<'info, Checkpoint>,

    #[account(
        seeds = [PAYOUT_CHECKPOINT_CLAIM_RECORD_SEED.as_bytes(), cruncher.key().as_ref(), crunch.key().as_ref()],
        bump = payout_claim_record.bump,
    )]
    pub payout_claim_record: Account<'info, CheckpointClaimRecord>,

    pub system_program: Program<'info, System>,
}

pub fn checkpoint_claim(ctx: Context<CheckpointClaim>, checkpoint_id: String) -> Result<()> {
    
    let checkpoint =& ctx.accounts.checkpoint;
    //let cruncher = &ctx.accounts.cruncher;
    let payout_claim_record = &mut ctx.accounts.payout_claim_record;

    let last_checkpoint_index = payout_claim_record.checkpoint_index;
    let current_checkpoint_index = checkpoint_id.parse::<u16>().unwrap();
    require!(current_checkpoint_index == last_checkpoint_index + 1, ErrorCode::ShouldClaimInOrder);
    
    let cruncher_index = payout_claim_record.cruncher_index;
    let amount_to_claim = checkpoint.prizes.iter().find(|p| p.cruncher_index == cruncher_index).unwrap().prize;

    payout_claim_record.checkpoint_index = current_checkpoint_index;
    
    msg!("Amount to claim: {}", amount_to_claim);

    Ok(())
}
