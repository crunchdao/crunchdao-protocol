use anchor_lang::prelude::*;

pub const MAX_COORDINATOR_NAME_LENGTH_SHARED: u8 = 32;

// Program IDs - Single source of truth for all programs
// These are compile-time Pubkey constants
pub const COORDINATOR_PROGRAM_ID: Pubkey = pubkey!("CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN");
pub const COORDINATOR_POOL_PROGRAM_ID: Pubkey =
    pubkey!("h6xvdujoHa6FNB42JeC3pktXyssShCUX5BKzeJGCKix");
pub const STAKING_PROGRAM_ID: Pubkey = pubkey!("F5JK739h8ADzhG5xGwezYcYVq4enYM1LPuCkbwQg13G2");
