use {
    crate::errors::ErrorCode,
    anchor_lang::{prelude::*, solana_program::clock::UnixTimestamp},
    std::convert::TryInto,
};

const EPOCH_DURATION: u64 = 3600 * 24 * 7;
const SEASON_START_EPOCH: u64 = 2914; // Just assumption that season 0 starts in 4 weeks

/// Returns the current epoch relative to SEASON_START_EPOCH
/// Returns 0 if current time is before SEASON_START_EPOCH
pub fn get_current_epoch() -> Result<u64> {
    let now_ts: i64 = get_current_time();
    let absolute_epoch = time_to_epoch(now_ts)?;

    if absolute_epoch < SEASON_START_EPOCH {
        Ok(0)
    } else {
        Ok(absolute_epoch - SEASON_START_EPOCH)
    }
}

pub fn time_to_epoch(now_ts: UnixTimestamp) -> Result<u64> {
    TryInto::<u64>::try_into(now_ts)
        .map_err(|_| ErrorCode::GenericOverflow)?
        .checked_div(EPOCH_DURATION)
        .ok_or_else(|| error!(ErrorCode::ZeroEpochDuration))
}

pub fn get_current_time() -> UnixTimestamp {
    Clock::get().unwrap().unix_timestamp
}
