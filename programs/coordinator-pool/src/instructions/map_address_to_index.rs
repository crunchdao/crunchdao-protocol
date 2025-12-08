use crate::constants::{ADDRESS_INDEX_MAP_ITEM_SEED, COORDINATOR_POOL_CONFIG};
use crate::state::{
    address_index_map::{AddressIndexMapItem, AddressIndexMapper},
    config::CoordinatorPoolConfig,
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
#[instruction(address: Pubkey)]
pub struct MapAddressToNextIndex<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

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
        payer = signer,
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
