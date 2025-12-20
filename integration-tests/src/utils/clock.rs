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

    for _ in 0..epochs {
        clock.slot = clock.slot.saturating_add(1);
        ctx.program_context
            .warp_to_slot(clock.slot)
            .expect("failed to warp to target slot");
        ctx.program_context.set_sysvar(&clock);
    }
}
