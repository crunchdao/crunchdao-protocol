use coordinator_pool::{
    constants::MAX_COORDINATORS,
    state::{
        coordinator_pool::{AdvanceEpochParams, CoordinatorPoolData},
        emission_checkpoint::{EmissionCheckpointEvent, EmissionCheckpointsBuffer},
        season::Season,
    },
};

pub fn init_pool_data() -> Box<CoordinatorPoolData> {
    let pool_data = unsafe {
        let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
        let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
        Box::from_raw(ptr)
    };
    pool_data
}

const DEFAULT_MAX_EFFECTIVE_STAKE: u64 = 1000;
const DEFAULT_COORDINATOR_FUND_PCT: u64 = 10;
const DEFAULT_STAKER_FUND_PCT: u64 = 10;
const DEFAULT_COORDINATOR_MIN_ACTIVATION_SELF_STAKE: u64 = 100;
const DEFAULT_COORDINATOR_MIN_ACTIVE_STAKE: u64 = 100;
const DEFAULT_BASE_EMISSION: u64 = 100_000;
const DEFAULT_SEASON_EMISSION: u64 = 200_000;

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
        coordinator_fund_pct: DEFAULT_COORDINATOR_FUND_PCT,
        staker_fund_pct: DEFAULT_STAKER_FUND_PCT,
        coordinator_min_activation_selfstake: DEFAULT_COORDINATOR_MIN_ACTIVATION_SELF_STAKE,
        coordinator_min_active_stake: DEFAULT_COORDINATOR_MIN_ACTIVE_STAKE,
        emission_checkpoints_buffer,
    }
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
