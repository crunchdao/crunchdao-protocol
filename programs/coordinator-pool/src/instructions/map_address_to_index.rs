use crate::constants::{
    ADDRESS_INDEX_MAP_ITEM_SEED, ANCHOR_DISCRIMINATOR, COORDINATOR_POOL_CONFIG, EPOCH_CLAIM_RECORD,
};
use crate::errors::CoordinatorPoolError;

use crate::state::address_index_map::MAX_ADDRESS_INDICES;
use crate::state::epoch_claim_record::EpochClaimRecord;
use crate::state::{
    address_index_map::{AddressIndexMapItem, AddressIndexMapper},
    config::CoordinatorPoolConfig,
};
use crate::utils::utils::require_crunch_from_coordinator;
use anchor_lang::prelude::*;
use shared::checkpoint::CheckpointClaimRecord;
use shared::constants::COORDINATOR_SEED_CONSTANT;
use shared::coordinator::{Coordinator, CoordinatorState};
use shared::utils::claim_record_address_for_cruncher_wallet;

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

    //this will be called per coordinator, cruncher needs one address index map
    #[account(
        init_if_needed,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + AddressIndexMapItem::INIT_SPACE,
        seeds = [ADDRESS_INDEX_MAP_ITEM_SEED.as_bytes(), address.key().as_ref()],
        bump,
    )]
    pub address_index_map_item: Account<'info, AddressIndexMapItem>,

    //claim record exists per coordinator, so cruncher needs one per coordinator
    #[account(
        init,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + EpochClaimRecord::INIT_SPACE,
        seeds = [EPOCH_CLAIM_RECORD.as_bytes(), coordinator.key().as_ref(), address.key().as_ref()],
        bump,
    )]
    pub epoch_claim_record: Account<'info, EpochClaimRecord>,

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

    let claim_record_address = claim_record_address_for_cruncher_wallet(
        &address,
        &ctx.accounts.payout_claim_record.crunch,
    );

    require_eq!(
        ctx.accounts.payout_claim_record.key(),
        claim_record_address,
        CoordinatorPoolError::OnlyValidCrunchersAllowed,
    );

    let mut address_index_map = ctx.accounts.address_index_map.load_mut()?;
    let address_index_map_item = &mut ctx.accounts.address_index_map_item;

    if address_index_map_item.address == Pubkey::default() {
        let next_index = address_index_map.next_index as usize;
        require!(
            next_index < MAX_ADDRESS_INDICES,
            CoordinatorPoolError::InvalidAddressIndexOverflow
        );
        address_index_map.index[next_index] = next_index as u32;
        address_index_map.address[next_index] = address;
        address_index_map.next_index += 1;

        address_index_map_item.bump = ctx.bumps.address_index_map_item;
        address_index_map_item.index = next_index as u32;
        address_index_map_item.address = address;
    }

    let epoch_claim_record = &mut ctx.accounts.epoch_claim_record;
    epoch_claim_record.claimer = address;
    epoch_claim_record.bump = ctx.bumps.epoch_claim_record;
    Ok(())
}
