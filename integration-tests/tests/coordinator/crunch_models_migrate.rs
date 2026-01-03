use {
    anchor_lang::prelude::*,
    bytemuck::bytes_of,
    coordinator::state::{
        crunch_models::{ActiveModel, CrunchModels, DesiredState as DesiredStateVec},
        crunch_models_zerocopy::{CrunchModelsZeroCopy, DesiredState as DesiredStateZeroCopy},
    },
    integration_tests::{
        coordinator_helpers::{
            fixtures::store_anchor_account,
            instructions::setup_crunch_models_config_instruction,
        },
        utils::helpers::{fetch_account_data, fetch_zero_copy_account},
    },
    shared::crunch::CrunchState,
    solana_program_test::ProgramTest,
    solana_sdk::{
        account::{Account, AccountSharedData},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

#[tokio::test]
async fn test_crunch_models_migrate_to_zero_copy() {
    let manifest_dir = env!("CARGO_MANIFEST_DIR");
    let deploy_dir = format!("{}/../target/deploy", manifest_dir);
    std::env::set_var("SBF_OUT_DIR", &deploy_dir);

    let mut program_test = ProgramTest::default();
    program_test.prefer_bpf(true);
    program_test.add_program("coordinator", coordinator::ID, None);

    let signer = Keypair::new();
    program_test.add_account(
        signer.pubkey(),
        Account {
            lamports: 10_000_000_000,
            data: vec![],
            owner: system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    let mut context = program_test.start_with_context().await;

    let (crunch_pubkey, crunch_bump) = Pubkey::find_program_address(
        &[
            coordinator::constants::CRUNCH_SEED.as_bytes(),
            b"crunch-migrate",
        ],
        &coordinator::ID,
    );

    let crunch_account = coordinator::state::crunch::Crunch {
        coordinator: signer.pubkey(),
        bump: crunch_bump,
        reward_vault_authority_bump: 0,
        reward_vault: Pubkey::new_unique(),
        reward_vault_bump: 0,
        state: CrunchState::Started,
        last_checkpoint_index: 0,
        max_models_per_cruncher: 5,
        payout_amount: 0,
        coordinator_node_ip: String::new(),
        name: crunch_name.clone(),
        crunchers: Vec::new(),
    };
    store_anchor_account(
        &mut context,
        &crunch_pubkey,
        &crunch_account,
        coordinator::ID,
    );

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

    let (crunch_models_pubkey, crunch_models_bump) = Pubkey::find_program_address(
        &[
            coordinator::constants::CRUNCH_MODELS_SEED.as_bytes(),
            crunch_pubkey.as_ref(),
        ],
        &coordinator::ID,
    );
    let crunch_models_account = CrunchModels {
        initialized: true,
        bump: crunch_models_bump,
        crunch_id: crunch_pubkey,
        models: models.clone(),
    };
    store_anchor_account(
        &mut context,
        &crunch_models_pubkey,
        &crunch_models_account,
        coordinator::ID,
    );

    let (crunch_models_config_pubkey, crunch_models_config_bump) = Pubkey::find_program_address(
        &[
            coordinator::constants::CRUNCH_MODELS_CONFIG_SEED.as_bytes(),
            crunch_pubkey.as_ref(),
        ],
        &coordinator::ID,
    );
    let crunch_models_config = coordinator::state::crunch_models::CrunchModelsConfig {
        bump: crunch_models_config_bump,
        crunch_models_address: None,
    };
    store_anchor_account(
        &mut context,
        &crunch_models_config_pubkey,
        &crunch_models_config,
        coordinator::ID,
    );

    let zero_copy_key = Keypair::new();
    let zero_copy_account = CrunchModelsZeroCopy::default();
    let mut zero_copy_data = Vec::with_capacity(8 + core::mem::size_of::<CrunchModelsZeroCopy>());
    zero_copy_data.extend_from_slice(&CrunchModelsZeroCopy::DISCRIMINATOR);
    zero_copy_data.extend_from_slice(bytes_of(&zero_copy_account));
    let rent = solana_sdk::rent::Rent::default().minimum_balance(zero_copy_data.len());
    context.set_account(
        &zero_copy_key.pubkey(),
        &AccountSharedData::from(Account {
            lamports: rent,
            data: zero_copy_data,
            owner: coordinator::ID,
            executable: false,
            rent_epoch: 0,
        }),
    );

    setup_crunch_models_config_instruction(
        &mut context.banks_client,
        &signer,
        crunch_pubkey,
        crunch_models_config_pubkey,
        Some(crunch_models_pubkey),
        Some(zero_copy_key.pubkey()),
    )
    .await
    .unwrap();

    let migrated =
        fetch_zero_copy_account::<CrunchModelsZeroCopy>(&mut context.banks_client, &zero_copy_key.pubkey())
            .await;
    assert_eq!(migrated.crunch_id, crunch_pubkey);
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
        fetch_account_data(&mut context.banks_client, &crunch_models_config_pubkey).await;
    assert_eq!(config.crunch_models_address, Some(zero_copy_key.pubkey()));
}
