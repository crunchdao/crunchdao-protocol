use {
    coordinator_pool::errors::CoordinatorPoolError,
    integration_tests::{
        assert_anchor_error,
        coordinator_pool::instructions::map_address_to_index_instruction::{
            fetch_mapper_snapshot, invoke_map_address, setup_map_address_env,
        },
    },
    solana_sdk::{pubkey::Pubkey, signature::Signer},
};

#[tokio::test]
async fn test_map_address_to_next_index_success() {
    let mut env = setup_map_address_env().await;
    invoke_map_address(&mut env).await.expect("success");

    let snapshot = fetch_mapper_snapshot(&mut env).await;
    assert_eq!(snapshot.next_index, 1);
    assert_eq!(snapshot.stored_index, 0);
    assert_eq!(snapshot.stored_address, env.cruncher_wallet.pubkey());
    assert_eq!(snapshot.map_item.address, env.cruncher_wallet.pubkey());
    assert_eq!(snapshot.map_item.index, 0);
}

#[tokio::test]
async fn test_map_address_to_next_index_invalid_crunch() {
    let mut env = setup_map_address_env().await;
    let wrong_coordinator = Pubkey::new_unique();
    env.set_crunch_owner(&wrong_coordinator);

    let result = invoke_map_address(&mut env).await;

    assert_anchor_error!(result, CoordinatorPoolError::InvalidCoordinatorForCrunch);
}

#[tokio::test]
async fn test_map_address_to_next_index_wrong_claim_crunch() {
    let mut env = setup_map_address_env().await;
    env.set_claim_record(env.cruncher_wallet.pubkey(), Pubkey::new_unique());

    let result = invoke_map_address(&mut env).await;

    assert_anchor_error!(result, CoordinatorPoolError::OnlyValidCrunchersAllowed);
}

#[tokio::test]
async fn test_map_address_to_next_index_wrong_owner() {
    let mut env = setup_map_address_env().await;
    env.set_claim_record(Pubkey::new_unique(), env.crunch_pubkey);

    let result = invoke_map_address(&mut env).await;

    assert_anchor_error!(result, CoordinatorPoolError::OnlyValidCrunchersAllowed);
}
