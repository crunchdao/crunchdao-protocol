use {
    anchor_lang::prelude::*,
    coordinator::state::{
        crunch_models::{ActiveModel, CrunchModels, DesiredState as DesiredStateVec},
        crunch_models_zerocopy::{CrunchModelsZeroCopy, DesiredState as DesiredStateZeroCopy},
    },
    integration_tests::{
        coordinator_helpers::{
            fixtures::{setup_crunch_fixture, store_anchor_account},
            instructions::setup_crunch_models_config_instruction,
        },
        utils::helpers::{fetch_account_data, fetch_zero_copy_account, setup_coordinator_test},
    },
    solana_sdk::{pubkey::Pubkey, signature::Keypair},
};

#[tokio::test]
async fn test_crunch_models_migrate_to_zero_copy() {
    let signer = Keypair::new();
    let mut context = setup_coordinator_test(&[&signer]).await;
    let crunch_name = "crunch-migrate";

    let fixture = setup_crunch_fixture(
        &mut context,
        &signer,
        &signer,
        crunch_name,
        "model-1",
    )
    .await;

    let models = vec![
        ActiveModel {
            model_key: Pubkey::new_unique(),
            desired_state: DesiredStateVec::START,
            cruncher_index: 0,
        },
        ActiveModel {
            model_key: Pubkey::new_unique(),
            desired_state: DesiredStateVec::STOP,
            cruncher_index: 1,
        },
    ];

    let crunch_models_account = CrunchModels {
        initialized: true,
        bump: fixture.crunch_models_bump,
        crunch_id: fixture.crunch_pubkey,
        models: models.clone(),
    };
    store_anchor_account(
        &mut context,
        &fixture.crunch_models_pubkey,
        &crunch_models_account,
        coordinator::ID,
    );

    let crunch_models_config = coordinator::state::crunch_models::CrunchModelsConfig {
        bump: fixture.crunch_models_config_bump,
        crunch_models_address: None,
    };
    store_anchor_account(
        &mut context,
        &fixture.crunch_models_config_pubkey,
        &crunch_models_config,
        coordinator::ID,
    );

    setup_crunch_models_config_instruction(
        &mut context.banks_client,
        &signer,
        crunch_name,
        fixture.crunch_pubkey,
        fixture.crunch_models_config_pubkey,
        Some(fixture.crunch_models_pubkey),
        Some(fixture.zero_copy_pubkey),
    )
    .await
    .unwrap();

    let migrated = fetch_zero_copy_account::<CrunchModelsZeroCopy>(
        &mut context.banks_client,
        &fixture.zero_copy_pubkey,
    )
    .await;
    assert_eq!(migrated.crunch_id, fixture.crunch_pubkey);
    assert_eq!(migrated.next_model_id as usize, models.len());
    for (idx, original) in models.iter().enumerate() {
        let migrated_model = migrated.models[idx];
        assert_eq!(migrated_model.model_key, original.model_key);
        assert_eq!(migrated_model.cruncher_index, original.cruncher_index);
        assert_eq!(
            migrated_model.desired_state,
            match original.desired_state {
                DesiredStateVec::START => DesiredStateZeroCopy::START as u8,
                DesiredStateVec::STOP => DesiredStateZeroCopy::STOP as u8,
            }
        );
    }

    let config: coordinator::state::crunch_models::CrunchModelsConfig =
        fetch_account_data(&mut context.banks_client, &fixture.crunch_models_config_pubkey).await;
    assert_eq!(config.crunch_models_address, Some(fixture.zero_copy_pubkey));
}
