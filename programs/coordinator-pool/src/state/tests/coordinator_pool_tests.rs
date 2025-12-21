use super::*;

const DEFAULT_MAX_EFFECTIVE_STAKE: u64 = 1000;
const DEFAULT_COORDINATOR_FUND_PCT: u64 = 10;
const DEFAULT_STAKER_FUND_PCT: u64 = 10;
const DEFAULT_COORDINATOR_MIN_ACTIVATION_SELF_STAKE: u64 = 100;
const DEFAULT_COORDINATOR_MIN_ACTIVE_STAKE: u64 = 100;
const DEFAULT_BASE_EMISSION: u64 = 100_000;
const DEFAULT_SEASON_EMISSION: u64 = 200_000;

fn create_emission_checkpoint_buffer() -> EmissionCheckpointsBuffer {
    EmissionCheckpointsBuffer {
        last_processed_epoch: 0,
        checkpoint_events: crate::state::emission_checkpoint::EmissionCheckpointEvent {
            checkpoint_counts: [0; MAX_COORDINATORS],
            checkpoints: unsafe { std::mem::zeroed() },
        },
    }
}

fn init_pool_data() -> Box<CoordinatorPoolData> {
    let pool_data = unsafe {
        let layout = std::alloc::Layout::new::<CoordinatorPoolData>();
        let ptr = std::alloc::alloc_zeroed(layout) as *mut CoordinatorPoolData;
        Box::from_raw(ptr)
    };
    pool_data
}

fn create_current_season(current_epoch: u64) -> Season {
    Season {
        start_epoch: current_epoch - 1,
        end_epoch: current_epoch + 2,
        epoch_emission: DEFAULT_SEASON_EMISSION,
        coordinators: Vec::new(),
    }
}

#[test]
fn assert_advance_moves_last_updated_epoch_by_one() {
    let current_epoch = 10;
    let mut emission_checkpoints_buffer = create_emission_checkpoint_buffer();
    let season = create_current_season(current_epoch);

    let params = AdvanceEpochParams {
        base_emission: DEFAULT_BASE_EMISSION,
        current_epoch,
        season: Some(season),
        max_effective_stake: DEFAULT_MAX_EFFECTIVE_STAKE,
        coordinator_fund_pct: DEFAULT_COORDINATOR_FUND_PCT,
        staker_fund_pct: DEFAULT_STAKER_FUND_PCT,
        coordinator_min_activation_selfstake: DEFAULT_COORDINATOR_MIN_ACTIVATION_SELF_STAKE,
        coordinator_min_active_stake: DEFAULT_COORDINATOR_MIN_ACTIVE_STAKE,
        emission_checkpoints_buffer: &mut emission_checkpoints_buffer,
    };

    let mut pool_data = init_pool_data();
    let start_epoch = 4;
    pool_data.last_updated_epoch = start_epoch;

    let _ = pool_data.advance(params);

    assert_eq!(start_epoch + 1, pool_data.last_updated_epoch);
}
