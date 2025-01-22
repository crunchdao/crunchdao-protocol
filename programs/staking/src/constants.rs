use anchor_lang::prelude::*;

#[constant]
pub const STAKING_CONFIG_SEED: &str = "staking_config";

#[constant]
pub const AUTHORITY_SEED: &str = "authority";

#[constant]
pub const DEPOSIT_SEED: &str = "deposit";

#[constant]
pub const STAKING_ACCOUNT_SEED: &str = "staking_account";

#[constant]
pub const STAKING_POSITIONS_SEED: &str = "staking_positions";

#[constant]
pub const STAKING_POOL_SEED: &str = "staking_pool";

#[constant]
pub const BONDING_CURVE_COEFFICIENT: u64 = 10_0000;

pub const DISCRIMINATOR: usize = 8;
