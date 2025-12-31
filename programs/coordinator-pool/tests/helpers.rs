use coordinator_pool::{
    constants::{CRUNCH_DECIMALS_MULTIPLIER, MAX_COORDINATORS},
    state::{
        coordinator_pool::{AdvanceEpochParams, CoordinatorEmissionConfig, CoordinatorPoolData},
        emission_checkpoint::{EmissionCheckpointEvent, EmissionCheckpointsBuffer},
        season::Season,
    },
    types::frac64,
    utils::types::FRAC_64_MULTIPLIER,
};

pub fn init_pool_data() -> Box<CoordinatorPoolData> {
    let mut pool_data = unsafe {
        let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
        let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
        Box::from_raw(ptr)
    };
    for config in pool_data.coordinator_emissions_config.iter_mut() {
        *config = CoordinatorEmissionConfig::default();
    }
    pool_data
}

pub fn fp(percentage: u64) -> frac64 {
    percentage * FRAC_64_MULTIPLIER / 100 as frac64
}

const DEFAULT_MAX_EFFECTIVE_STAKE: u64 = 1000 * CRUNCH_DECIMALS_MULTIPLIER;
const DEFAULT_COORDINATOR_FUND_PCT: u64 = 10; // percentage value converted to frac64 via fp()
const DEFAULT_STAKER_FUND_PCT: u64 = 10; // percentage value converted to frac64 via fp()
const DEFAULT_COORDINATOR_MIN_ACTIVATION_SELF_STAKE: u64 = 100;
const DEFAULT_COORDINATOR_MIN_ACTIVE_STAKE: u64 = 100;
const DEFAULT_BASE_EMISSION: u64 = 100_000 * CRUNCH_DECIMALS_MULTIPLIER;
const DEFAULT_SEASON_EMISSION: u64 = 200_000 * CRUNCH_DECIMALS_MULTIPLIER;

pub fn create_advance_params<'a>(
    epoch: u64,
    season: Season,
    emission_checkpoints_buffer: &'a mut EmissionCheckpointsBuffer,
) -> AdvanceEpochParams<'a> {
    AdvanceEpochParams {
        base_emission: DEFAULT_BASE_EMISSION,
        current_epoch: epoch,
        season: Some(season),
        max_effective_stake: DEFAULT_MAX_EFFECTIVE_STAKE,
        coordinator_fund_pct: fp(DEFAULT_COORDINATOR_FUND_PCT),
        staker_fund_pct: fp(DEFAULT_STAKER_FUND_PCT),
        coordinator_min_activation_selfstake: DEFAULT_COORDINATOR_MIN_ACTIVATION_SELF_STAKE,
        coordinator_min_active_stake: DEFAULT_COORDINATOR_MIN_ACTIVE_STAKE,
        emission_checkpoints_buffer,
    }
}

pub fn advance_pool_epoch<'a>(
    pool: &mut CoordinatorPoolData,
    epoch: u64,
    season: &Season,
    emission_checkpoints_buffer: &'a mut EmissionCheckpointsBuffer,
) -> anchor_lang::Result<()> {
    let params = create_advance_params(epoch, season.clone(), emission_checkpoints_buffer);
    pool.advance(params)
}

pub fn create_emission_checkpoint_buffer() -> EmissionCheckpointsBuffer {
    EmissionCheckpointsBuffer {
        last_processed_epoch: 0,
        checkpoint_events: EmissionCheckpointEvent {
            checkpoint_counts: [0; MAX_COORDINATORS],
            checkpoints: unsafe { std::mem::zeroed() },
        },
    }
}

pub fn create_current_season(current_epoch: u64) -> Season {
    Season {
        start_epoch: current_epoch - 1,
        end_epoch: current_epoch + 2,
        epoch_emission: DEFAULT_SEASON_EMISSION,
        coordinators: Vec::new(),
    }
}
