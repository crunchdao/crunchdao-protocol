use anchor_lang::prelude::*;

#[constant]
pub const STAKING_CONFIG_SEED: &str = "staking_config_v2";

#[constant]
pub const DEPOSIT_AUTHORITY_SEED: &str = "deposit_authority";

#[constant]
pub const DEPOSIT_SEED: &str = "deposit";

#[constant]
pub const STAKING_ACCOUNT_SEED: &str = "staking_account";

#[constant]
pub const STAKING_POSITIONS_SEED: &str = "staking_positions";

#[constant]
pub const STAKING_POOL_SEED: &str = "staking_pool";

#[constant]
pub const STAKING_POOL_ATA_SEED: &str = "staking_pool_ata";

#[constant]
pub const STAKING_POOL_AUTHORITY_SEED: &str = "staking_pool_authority";

#[constant]
pub const STAKING_POOL_GOVERNANCE_SEED: &str = "staking_pool_governance";

#[constant]
pub const VOTER_RECORD_SEED: &str = "voter_record";

#[constant]
pub const MAX_VOTER_RECORD_SEED: &str = "max_voter_record";

#[constant]
pub const STREAMFLOW_METADATA_SEED: &str = "streamflow_metadata";

pub const DISCRIMINATOR: usize = 8;
//for consistency with coordinator programs, will rename later everything to ANCHOR_DISCRIMINATOR
pub const ANCHOR_DISCRIMINATOR: usize = DISCRIMINATOR;

// This parameter allows use to change the steepness of the bonding curve and is derived from the minimum stake amount
// a coordinator needs to supply.
#[constant]
pub const SQRT_BONDING_CURVE_SCALE: u64 = 50_000 * 10_u64.pow(8); // TODO: this should maybe be in the config

// tolerance on 0.01 fluctiations because of lossfull operations
#[constant]
pub const TOLERANCE: u64 = 1 * 10_u64.pow(6); // TODO: mode to constants
