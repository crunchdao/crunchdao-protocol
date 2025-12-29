use anchor_lang::prelude::*;

//this would imply size of 7_200_000 for the AddressIndexMapper zero copy account
// pub const MAX_ADDRESS_INDICES: usize = 200_000;
pub const MAX_ADDRESS_INDICES: usize = 10_000;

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
    pub index: [u32; MAX_ADDRESS_INDICES], //TODO: this field makes no sense, should remove it
    pub address: [Pubkey; MAX_ADDRESS_INDICES],
}
