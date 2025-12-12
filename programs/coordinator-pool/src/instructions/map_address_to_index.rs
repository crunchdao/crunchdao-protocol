use crate::constants::{ADDRESS_INDEX_MAP_ITEM_SEED, COORDINATOR_POOL_CONFIG};
use crate::errors::CoordinatorPoolError;

use crate::state::{
    address_index_map::{AddressIndexMapItem, AddressIndexMapper},
    config::CoordinatorPoolConfig,
};
use crate::utils::utils::require_crunch_from_coordinator;
use anchor_lang::prelude::*;
use shared::checkpoint::CheckpointClaimRecord;
use shared::constants::{
    CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, COORDINATOR_SEED_CONSTANT, CRUNCHER_SEED_CONSTANT,
};
use shared::coordinator::{Coordinator, CoordinatorState};

#[derive(Accounts)]
#[instruction(address: Pubkey)]
pub struct MapAddressToNextIndex<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    /// CHECK: Manual deserialization to extract and verify coordinator field
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account(owner = shared::ID)]
    pub payout_claim_record: Account<'info, CheckpointClaimRecord>,

    #[account(
        mut,
        seeds = [COORDINATOR_SEED_CONSTANT.as_bytes(), payer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ CoordinatorPoolError::OnlyApprovedCoordinatorsAllowed,
        seeds::program = shared::ID,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = address_index_map
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(mut)]
    pub address_index_map: AccountLoader<'info, AddressIndexMapper>,

    #[account(
        init,
        payer = payer,
        space = 8 + AddressIndexMapItem::INIT_SPACE,
        seeds = [ADDRESS_INDEX_MAP_ITEM_SEED.as_bytes(), address.key().as_ref()],
        bump,
    )]
    pub address_index_map_item: Account<'info, AddressIndexMapItem>,

    pub system_program: Program<'info, System>,
}

pub fn map_address_to_next_index(
    ctx: Context<MapAddressToNextIndex>,
    address: Pubkey,
) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.payer.key())?;
    require_eq!(
        ctx.accounts.payout_claim_record.crunch,
        ctx.accounts.crunch.key(),
        CoordinatorPoolError::OnlyValidCrunchersAllowed,
    );

    let cruncher_address = Pubkey::find_program_address(
        &[CRUNCHER_SEED_CONSTANT.as_bytes(), address.as_ref()],
        &shared::ID,
    )
    .0;

    let claim_record_address = Pubkey::find_program_address(
        &[
            CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT.as_bytes(),
            ctx.accounts.crunch.key().as_ref(),
            cruncher_address.as_ref(),
        ],
        &shared::ID,
    )
    .0;

    require_eq!(
        ctx.accounts.payout_claim_record.key(),
        claim_record_address,
        CoordinatorPoolError::OnlyValidCrunchersAllowed,
    );

    let mut address_index_map = ctx.accounts.address_index_map.load_mut()?;
    let address_index_map_item = &mut ctx.accounts.address_index_map_item;

    let next_index = address_index_map.next_index as usize;
    address_index_map.index[next_index] = next_index as u32;
    address_index_map.address[next_index] = address;
    address_index_map.next_index += 1;

    address_index_map_item.bump = ctx.bumps.address_index_map_item;
    address_index_map_item.index = next_index as u32;
    address_index_map_item.address = address;
    Ok(())
}
