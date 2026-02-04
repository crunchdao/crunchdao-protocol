use anchor_lang::prelude::*;

// Use coordinator program ID since the shared structs (Coordinator, Checkpoint)
// conceptually belong to the coordinator program's state
// The #[account] macro requires crate::ID to exist for discriminators
declare_id!("CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN");

pub const CRUNCH_DISCRIMINATOR: [u8; 8] = [93, 242, 143, 57, 202, 120, 98, 39];

pub mod checkpoint;
pub mod constants;
pub mod coordinator;
pub mod crunch;
pub mod crunch_models;
pub mod cruncher;
pub mod model;
pub mod utils;
