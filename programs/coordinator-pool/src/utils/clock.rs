use {
    anchor_lang::{prelude::*, solana_program::clock::UnixTimestamp},
    std::convert::TryInto,
};

pub const EPOCH_DURATION: u64 = if cfg!(feature = "test-epoch") {
    60 * 60 * 24 // 1 day
} else {
    60 * 60 * 24 * 7 // 1 week
};

pub fn get_current_epoch() -> Result<u64> {
    let now_ts = get_current_time();
    time_to_epoch(now_ts)
}

pub fn time_to_epoch(now_ts: UnixTimestamp) -> Result<u64> {
    Ok(TryInto::<u64>::try_into(now_ts)? / EPOCH_DURATION)
}

pub fn get_current_time() -> UnixTimestamp {
    Clock::get().unwrap().unix_timestamp
}
