pub const MAX_COORDINATORS: usize = 215; // Keep small for now to mitigate costs, but later this needs to be larger
pub const MAX_EVENTS: usize = 52;
pub const MAX_CRUNCHES_PER_COORDINATOR: usize = 5;

pub const MAX_CRUNCHERS_PER_EVENT: usize = 100;
pub const MAX_COMPUTE_PROVIDERS_PER_EVENT: usize = 2;
pub const MAX_DATA_PROVIDERS_PER_EVENT: usize = 5;

pub const COORDINATOR_POOL_CONFIG: &str = "coordinator_pool_config_v3";
pub const DELEGATION_RECORD: &str = "delegation_record";

pub const ANCHOR_DISCRIMINATOR: usize = 8;

pub const SEASONS_SEED: &str = "seasons";

pub const CRUNCH_DECIMALS_MULTIPLIER: u64 = 1_000_000;
pub const MAX_BASE_EMISSION: u64 = 1_000_000 * CRUNCH_DECIMALS_MULTIPLIER; // 1 million CRNCH per epoch
