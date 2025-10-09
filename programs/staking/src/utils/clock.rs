use {
    crate::errors::ErrorCode,
    anchor_lang::{prelude::*, solana_program::clock::UnixTimestamp},
    std::convert::TryInto,
};

const EPOCH_DURATION: u64 = 3600 * 24 * 7;

/// Computes Pyth clock.
/// Right now it's just the current Unix timestamp divided by the epoch length
pub fn get_current_epoch() -> Result<u64> {
    let now_ts: i64 = get_current_time();
    time_to_epoch(now_ts)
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
