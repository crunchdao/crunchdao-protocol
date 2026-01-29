use crate::constants::{ANCHOR_DISCRIMINATOR, EPOCH_CLAIM_RECORD_PROVIDER};
use crate::errors::CoordinatorPoolError;

use crate::state::epoch_claim_record::EpochClaimRecord;
use crate::utils::utils::require_crunch_from_coordinator;
use anchor_lang::prelude::*;
use shared::constants::COORDINATOR_SEED_CONSTANT;
use shared::coordinator::{Coordinator, CoordinatorState};
use staking::utils::get_current_epoch;

#[derive(Accounts)]
#[instruction(address: Pubkey)]
pub struct RegisterProvider<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    /// CHECK: Manual deserialization to extract and verify coordinator field
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [COORDINATOR_SEED_CONSTANT.as_bytes(), payer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ CoordinatorPoolError::OnlyApprovedCoordinatorsAllowed,
        seeds::program = shared::ID,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        init,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + EpochClaimRecord::INIT_SPACE,
        seeds = [EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(), coordinator.owner.key().as_ref(), address.key().as_ref()],
        bump,
    )]
    pub epoch_claim_record: Account<'info, EpochClaimRecord>,

    pub system_program: Program<'info, System>,
}

pub fn register_provider(ctx: Context<RegisterProvider>, address: Pubkey) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.payer.key())?;

    let claim_record = &mut ctx.accounts.epoch_claim_record;
    claim_record.claimer = address;
    claim_record.bump = ctx.bumps.epoch_claim_record;
    claim_record.last_epoch = get_current_epoch()?;
    Ok(())
}
