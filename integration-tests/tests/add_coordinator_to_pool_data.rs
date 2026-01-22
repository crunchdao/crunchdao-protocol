use {
    coordinator_pool::state::coordinator_pool::{CoordinatorEmissionConfig, CoordinatorPoolData},
    integration_tests::{
        coordinator_helpers::instructions::approve_coordinator,
        coordinator_pool::instructions::add_coordinator_to_pool,
        setup::{setup, SetupProps},
        utils::helpers::fetch_zero_copy_account,
    },
    solana_sdk::signature::Signer,
};

#[tokio::test]
async fn test_add_coordinator_sets_default_emission_config() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    approve_coordinator(&mut ctx.banks_client, &ctx.payer, &ctx.coordinator.pubkey())
        .await
        .expect("approve coordinator succeeds");

    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .expect("add coordinator succeeds");

    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    let coordinator_index = pool_data
        .coordinators
        .iter()
        .position(|pk| pk == &ctx.coordinator.pubkey())
        .expect("coordinator stored in pool");

    let config = pool_data.coordinator_emissions_config[coordinator_index];
    assert_eq!(
        config,
        CoordinatorEmissionConfig::default(),
        "coordinator should start with default emission config"
    );
}
