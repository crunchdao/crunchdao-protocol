use {
    anchor_spl::associated_token::{get_associated_token_address, spl_associated_token_account},
    coordinator::constants::COORDINATOR_SEED,
    coordinator_pool::{
        constants::COORDINATOR_POOL_CONFIG,
        state::config::CoordinatorPoolConfig,
        utils::clock::{time_to_epoch, EPOCH_DURATION},
    },
    integration_tests::{
        coordinator_helpers::instructions::{init_coordinator_config, register_coordinator},
        coordinator_pool::{
            advance_epoch_instruction,
            instructions::{
                add_coordinator_to_pool, add_delegation, create_season, init_coordinator_pool,
                initialise_seasons, lock_season,
            },
        },
        staking_helpers::instructions::create_stake_account,
        utils::{
            helpers::{fetch_account_data, submit_transaction},
            token::mint_to,
        },
    },
    solana_program_test::{ProgramTest, ProgramTestContext},
    solana_sdk::{
        account::Account,
        clock::Clock,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
    spl_token::ID as SPL_TOKEN_PROGRAM_ID,
    staking::constants::DEPOSIT_SEED,
};

struct AdvanceEpochEnv {
    context: ProgramTestContext,
    payer: Keypair,
    crnch_mint: Keypair,
    coordinator: Keypair,
    emission_checkpoints_buffer: Keypair,
    pool_config_pubkey: Pubkey,
    pool_data_pubkey: Pubkey,
    coordinator_pubkey: Pubkey,
}

async fn setup_advance_epoch_env() -> AdvanceEpochEnv {
    let manifest_dir = env!("CARGO_MANIFEST_DIR");
    let deploy_dir = format!("{}/../target/deploy", manifest_dir);
    std::env::set_var("SBF_OUT_DIR", &deploy_dir);

    let mut program_test = ProgramTest::default();
    program_test.add_program("coordinator_pool", coordinator_pool::ID, None);
    program_test.add_program("staking", staking::ID, None);
    program_test.add_program("coordinator", coordinator::ID, None);
    program_test.prefer_bpf(true);

    let payer = Keypair::new();
    let crnch_mint = Keypair::new();
    let coordinator = Keypair::new();
    let pool_data = Keypair::new();
    let emission_checkpoints_buffer = Keypair::new();

    program_test.add_account(
        payer.pubkey(),
        Account {
            lamports: 400_000_000_000,
            data: vec![],
            owner: system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    program_test.add_account(
        coordinator.pubkey(),
        Account {
            lamports: 10_000_000_000,
            data: vec![],
            owner: system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    let pool_config_pubkey =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;
    let pool_data_pubkey = pool_data.pubkey();
    let coordinator_pubkey = Pubkey::find_program_address(
        &[COORDINATOR_SEED.as_bytes(), coordinator.pubkey().as_ref()],
        &coordinator::ID,
    )
    .0;

    let mut context = program_test.start_with_context().await;

    integration_tests::utils::token::init_mint_account(
        &mut context.banks_client,
        &payer,
        &crnch_mint,
        6,
    )
    .await;

    integration_tests::staking_helpers::instructions::init_staking_config(
        &mut context.banks_client,
        &payer,
        crnch_mint.pubkey(),
        pool_config_pubkey,
    )
    .await
    .unwrap();

    init_coordinator_config(&mut context.banks_client, &payer, crnch_mint.pubkey())
        .await
        .unwrap();
    register_coordinator(
        &mut context.banks_client,
        &coordinator,
        "Test Coordinator".to_string(),
    )
    .await
    .unwrap();

    init_coordinator_pool(
        &mut context.banks_client,
        &payer,
        &pool_data,
        &emission_checkpoints_buffer,
        crnch_mint.pubkey(),
        100_000_000_000,
        100_000_000,
        100_000_000,
        500_000_000,
        50,
        50,
    )
    .await
    .unwrap();

    AdvanceEpochEnv {
        context,
        payer,
        crnch_mint,
        coordinator,
        emission_checkpoints_buffer,
        pool_config_pubkey,
        pool_data_pubkey,
        coordinator_pubkey,
    }
}

#[tokio::test(flavor = "current_thread")]
async fn test_advance_epoch_accrues_emissions() {
    let mut env = setup_advance_epoch_env().await;

    let season_epoch_emission = 5_000_000_000;
    let self_delegation_amount = 200_000_000;
    let external_delegation_amount = 250_000_000;
    let pool_reward_custody =
        get_associated_token_address(&env.pool_config_pubkey, &env.crnch_mint.pubkey());
    let coordinator_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), env.coordinator.pubkey().as_ref()],
        &staking::ID,
    )
    .0;
    let delegator_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), env.payer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let current_epoch = {
        let clock = env
            .context
            .banks_client
            .get_sysvar::<Clock>()
            .await
            .unwrap();
        time_to_epoch(clock.unix_timestamp).expect("current epoch")
    };

    {
        let banks_client = &mut env.context.banks_client;
        // Create the pool reward custody ATA owned by the pool config PDA.
        let create_ata_ix =
            spl_associated_token_account::instruction::create_associated_token_account(
                &env.payer.pubkey(),
                &env.pool_config_pubkey,
                &env.crnch_mint.pubkey(),
                &SPL_TOKEN_PROGRAM_ID,
            );
        submit_transaction(
            banks_client,
            &[create_ata_ix],
            &env.payer.pubkey(),
            &[&env.payer],
            "create pool reward ATA",
        )
        .await
        .expect("failed to create reward custody account");

        // Prepare stake accounts for the coordinator (self stake) and an external delegator.
        create_stake_account(banks_client, &env.coordinator, env.crnch_mint.pubkey())
            .await
            .unwrap();
        create_stake_account(banks_client, &env.payer, env.crnch_mint.pubkey())
            .await
            .unwrap();

        // Fund the deposit accounts so both delegators can stake above the minimums.
        mint_to(
            banks_client,
            &env.payer,
            &env.crnch_mint.pubkey(),
            &coordinator_deposit,
            self_delegation_amount,
        )
        .await;
        mint_to(
            banks_client,
            &env.payer,
            &env.crnch_mint.pubkey(),
            &delegator_deposit,
            external_delegation_amount,
        )
        .await;

        // Add the coordinator to the pool.
        add_coordinator_to_pool(
            banks_client,
            &env.payer,
            &env.pool_data_pubkey,
            &env.coordinator.pubkey(),
        )
        .await
        .unwrap();

        // Initialize seasons and create an always-active season used by the test.
        initialise_seasons(banks_client, &env.payer).await.unwrap();
        create_season(
            banks_client,
            &env.payer,
            current_epoch,
            current_epoch + 10,
            season_epoch_emission,
        )
        .await
        .unwrap();
        lock_season(banks_client, &env.payer, &env.pool_data_pubkey, 0, vec![0])
            .await
            .unwrap();

        // Self delegation (qualifies the coordinator) and an external delegation.
        add_delegation(
            banks_client,
            &env.coordinator,
            &env.pool_data_pubkey,
            &env.coordinator_pubkey,
            self_delegation_amount,
        )
        .await
        .unwrap();
        add_delegation(
            banks_client,
            &env.payer,
            &env.pool_data_pubkey,
            &env.coordinator_pubkey,
            external_delegation_amount,
        )
        .await
        .unwrap();

        // First advance folds in the pending delegations.
        advance_epoch_instruction::advance_epoch(
            banks_client,
            &env.payer,
            &env.pool_data_pubkey,
            &env.emission_checkpoints_buffer.pubkey(),
            &pool_reward_custody,
        )
        .await
        .unwrap();
    }

    // Warp the clock forward by one coordinator epoch to make the next advance valid.
    {
        let mut clock = env
            .context
            .banks_client
            .get_sysvar::<Clock>()
            .await
            .unwrap();
        clock.unix_timestamp += EPOCH_DURATION as i64;
        env.context.set_sysvar(&clock);
    }

    let (pool_last_epoch, pool_claimable, self_total, other_total, pool_config, expected_epoch) = {
        let banks_client = &mut env.context.banks_client;

        // Second advance should accrue base + season emissions now that the coordinator is active.
        advance_epoch_instruction::advance_epoch(
            banks_client,
            &env.payer,
            &env.pool_data_pubkey,
            &env.emission_checkpoints_buffer.pubkey(),
            &pool_reward_custody,
        )
        .await
        .unwrap();

        let pool_account = banks_client
            .get_account(env.pool_data_pubkey)
            .await
            .unwrap()
            .expect("pool data missing");
        let data_slice = &pool_account.data[8..];
        let mut offset = 0;
        let read_u64 = |offset: &mut usize| {
            let value = u64::from_le_bytes(data_slice[*offset..*offset + 8].try_into().unwrap());
            *offset += 8;
            value
        };
        let pool_last_epoch = read_u64(&mut offset);
        let pool_claimable = read_u64(&mut offset);
        offset += coordinator_pool::constants::MAX_COORDINATORS * 32;
        let delegation_state_size =
            std::mem::size_of::<coordinator_pool::state::coordinator_pool::DelegationState>();
        let del_state_bytes = coordinator_pool::constants::MAX_COORDINATORS * delegation_state_size;
        let other_total = read_u64(&mut offset);
        offset += delegation_state_size - 8;
        offset += del_state_bytes - delegation_state_size;
        let self_total = read_u64(&mut offset);

        let pool_config =
            fetch_account_data::<CoordinatorPoolConfig>(banks_client, &env.pool_config_pubkey)
                .await;
        let clock = banks_client.get_sysvar::<Clock>().await.unwrap();
        let expected_epoch = time_to_epoch(clock.unix_timestamp).expect("epoch conversion");
        (
            pool_last_epoch,
            pool_claimable,
            self_total,
            other_total,
            pool_config,
            expected_epoch,
        )
    };

    assert_eq!(pool_last_epoch, expected_epoch);
    assert_eq!(self_total, self_delegation_amount);
    assert_eq!(other_total, external_delegation_amount);

    let expected_claimable = pool_config.base_emission + season_epoch_emission;
    assert_eq!(pool_claimable, expected_claimable);
}
