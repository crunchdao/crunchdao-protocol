use anchor_lang::prelude::*;
use once_cell::sync::Lazy;

// Use coordinator program ID since the shared structs (Coordinator, Checkpoint)
// conceptually belong to the coordinator program's state
// The #[account] macro requires crate::ID to exist for discriminators
declare_id!("CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN");

pub static CRUNCH_DISCRIMINATOR: Lazy<[u8; 8]> = Lazy::new(|| {
    let hash = anchor_lang::solana_program::hash::hash(b"account:Crunch");
    let bytes = hash.to_bytes();
    [
        bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5], bytes[6], bytes[7],
    ]
});

pub mod checkpoint;
pub mod constants;
pub mod coordinator;
