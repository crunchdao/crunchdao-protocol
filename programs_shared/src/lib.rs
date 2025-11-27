use anchor_lang::prelude::*;

// Use coordinator program ID since the shared structs (Coordinator, Checkpoint)
// conceptually belong to the coordinator program's state
// The #[account] macro requires crate::ID to exist for discriminators
declare_id!("CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN");

pub mod checkpoint;
pub mod constants;
pub mod coordinator;
