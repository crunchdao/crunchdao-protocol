use {crate::setup::TestContext, solana_sdk::clock::Clock, staking::utils::clock::EPOCH_DURATION};

pub async fn advance_epochs(ctx: &mut TestContext, epochs: u64) {
    if epochs == 0 {
        return;
    }

    let mut clock: Clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let seconds = (EPOCH_DURATION * epochs) as i64;
    clock.unix_timestamp += seconds;
    clock.epoch += epochs;
    clock.epoch_start_timestamp += seconds;

    let new_slot = clock.slot.saturating_add(epochs + 1);
    clock.slot = new_slot;

    ctx.program_context
        .warp_to_slot(new_slot)
        .expect("failed to warp to target slot");
    ctx.program_context.set_sysvar(&clock);
}

/// Set the clock to a specific epoch (absolute, not relative)
///
/// This is useful for tests that need to control the exact epoch number,
/// such as when testing epoch-based reward claims that compare last_epoch
/// with current epoch.
pub async fn set_epoch(ctx: &mut TestContext, target_epoch: u64) {
    let mut clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let seconds = (target_epoch * EPOCH_DURATION) as i64;
    clock.epoch = target_epoch;
    clock.slot = target_epoch;
    clock.unix_timestamp = seconds;
    clock.epoch_start_timestamp = seconds;
    ctx.program_context.set_sysvar(&clock);
}
