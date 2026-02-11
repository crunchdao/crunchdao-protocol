use anchor_lang::constant;

use crate::types::FRAC_64_MULTIPLIER;

//pub const MAX_COORDINATORS: usize = 215; // Keep small for now to mitigate costs, but later this needs to be larger
pub const MAX_COORDINATORS: usize = 30; // falling back to 30 to reduce the SOL costs in devnet

pub const MAX_EVENTS: usize = 52;
pub const MAX_CRUNCHES_PER_COORDINATOR: usize = 5;

pub const EPOCH_DRAIN_RATE: u64 = FRAC_64_MULTIPLIER / 10; // 10% per epoch

pub const MAX_CRUNCHERS_PER_EVENT: usize = 20; // Reduced from 100 to fit within Solana's 10MB account limit
pub const MAX_COMPUTE_PROVIDERS_PER_EVENT: usize = 2;
pub const MAX_DATA_PROVIDERS_PER_EVENT: usize = 2;

#[constant]
pub const COORDINATOR_POOL_CONFIG: &str = "coordinator_pool_config_v3";
#[constant]
pub const DELEGATION_RECORD: &str = "delegation_record";
#[constant]
pub const EPOCH_CLAIM_RECORD: &str = "epoch_claim_record";

#[constant]
pub const EPOCH_CLAIM_RECORD_PROVIDER: &str = "epoch_claim_record_provider";

#[constant]
pub const SLASH_EVENT_SEED: &str = "slash-event";
#[constant]
pub const DEPOSIT_SEED: &str = "deposit";

pub const ANCHOR_DISCRIMINATOR: usize = 8;

pub const SEASONS_SEED: &str = "seasons";

pub const ADDRESS_INDEX_MAP_ITEM_SEED: &str = "address_index_map_item";

pub const CRUNCH_DECIMALS_MULTIPLIER: u64 = 1_000_000;
pub const MAX_BASE_EMISSION: u64 = 1_000_000 * CRUNCH_DECIMALS_MULTIPLIER; // 1 million CRNCH per epoch

// Constants for absolute crunch emission amounts
pub const MAX_CRUNCH_EMISSION: u64 = 200_000 * CRUNCH_DECIMALS_MULTIPLIER;

// Constants for percentage-based emission config
pub const EMISSION_PCT_COORDINATOR_MIN: u8 = 0;
pub const EMISSION_PCT_COORDINATOR_MAX: u8 = 40;

pub const EMISSION_PCT_STAKER_MIN: u8 = 20;
pub const EMISSION_PCT_STAKER_MAX: u8 = 40;

pub const EMISSION_PCT_CRUNCH_MIN: u8 = 20;
pub const EMISSION_PCT_CRUNCH_MAX: u8 = 100;

// Maximum delegator slash ratio: 30% (300_000 on the 1_000_000 = 100% scale).
// This matches the highest delegator slash in the tokenomics spec (Fraud Tier: up to 30%).
// Exposed as an Anchor constant so clients and governance can reference the recommended protocol max.
#[constant]
pub const MAX_DELEGATOR_SLASH_RATIO: u64 = 300_000;
