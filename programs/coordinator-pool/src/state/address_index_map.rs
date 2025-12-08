use anchor_lang::prelude::*;

pub const MAX_ADDRESS_INDICES: usize = 2_00_000;
pub const MAPPER_SIZE: usize = 7_200_000;

#[account]
#[derive(InitSpace)]
pub struct AddressIndexMapItem {
    pub bump: u8,
    pub index: u32,
    pub address: Pubkey,
}

#[account(zero_copy)]
#[repr(C)]
pub struct AddressIndexMapper {
    pub next_index: u32,
    pub index: [u32; MAX_ADDRESS_INDICES],
    pub address: [Pubkey; MAX_ADDRESS_INDICES],
}
