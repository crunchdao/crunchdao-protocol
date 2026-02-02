use {
    coordinator::constants::COORDINATOR_SEED,
    coordinator_pool::constants::COORDINATOR_POOL_CONFIG,
    solana_program_test::{BanksClient, ProgramTest, ProgramTestContext},
    solana_sdk::{
        account::Account,
        clock::Clock,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    spl_associated_token_account::get_associated_token_address,
    staking::constants::STAKING_CONFIG_SEED,
    staking::utils::clock::EPOCH_DURATION,
};

pub const STARTING_EPOCH: u64 = 1;

pub struct TestContext {
    pub banks_client: BanksClient,
    pub program_context: ProgramTestContext,
    pub payer: Keypair,
    pub slash_custody: Pubkey,
    pub reward_custody: Pubkey,
    pub crnch_mint: Keypair,
    pub coordinator: Keypair,
    pub coordinator_2: Keypair,
    pub coordinator_pubkey: Pubkey,
    pub coordinator_2_pubkey: Pubkey,
    pub pool_data: Keypair,
    pub emission_checkpoints_buffer: Keypair,
    pub address_index_map: Keypair,
    pub pool_config_pubkey: Pubkey,
    pub pool_data_pubkey: Pubkey,
    pub staking_config_pubkey: Pubkey,
}

pub struct SetupProps {
    pub init_coordinator_pool: bool,
    pub init_coordinator: bool,
    pub init_staking: bool,
    pub init_mint: bool,
}

pub async fn setup(props: SetupProps) -> TestContext {
    let SetupProps {
        init_coordinator_pool,
        init_coordinator,
        init_staking,
        init_mint,
    } = props;

    // Create a new program test
    // Set the SBF_OUT_DIR to point to the correct deploy directory
    // Respect CARGO_TARGET_DIR if set (for shared build cache)
    let manifest_dir = env!("CARGO_MANIFEST_DIR");
    let deploy_dir = if let Ok(cargo_target_dir) = std::env::var("CARGO_TARGET_DIR") {
        format!("{}/deploy", cargo_target_dir)
    } else {
        format!("{}/../target/deploy", manifest_dir)
    };
    std::env::set_var("SBF_OUT_DIR", &deploy_dir);

    let mut program_test = ProgramTest::default();

    // Add programs as upgradeable so they have ProgramData accounts
    program_test.add_upgradeable_program_to_genesis("coordinator_pool", &coordinator_pool::ID);
    program_test.add_upgradeable_program_to_genesis("staking", &staking::ID);
    program_test.add_upgradeable_program_to_genesis("coordinator", &coordinator::ID);

    program_test.prefer_bpf(true);

    // Create keypairs
    let payer = Keypair::new();
    let crnch_mint = Keypair::new();
    let coordinator = Keypair::new();
    let coordinator_2 = Keypair::new();
    let pool_data = Keypair::new();
    let emission_checkpoints_buffer = Keypair::new();
    let address_index_map = Keypair::new();

    // Fund the payer account
    program_test.add_account(
        payer.pubkey(),
        Account {
            lamports: 1_000_000_000_000,
            data: vec![],
            owner: solana_sdk::system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    // Fund the coordinator account
    program_test.add_account(
        coordinator.pubkey(),
        Account {
            lamports: 10_000_000_000,
            data: vec![],
            owner: solana_sdk::system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    program_test.add_account(
        coordinator_2.pubkey(),
        Account {
            lamports: 10_000_000_000,
            data: vec![],
            owner: solana_sdk::system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    // Derive PDAs
    let pool_config_pubkey =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let pool_data_pubkey = pool_data.pubkey();

    let staking_config_pubkey =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let coordinator_pubkey = Pubkey::find_program_address(
        &[COORDINATOR_SEED.as_bytes(), coordinator.pubkey().as_ref()],
        &coordinator::ID,
    )
    .0;

    let coordinator_2_pubkey = Pubkey::find_program_address(
        &[COORDINATOR_SEED.as_bytes(), coordinator_2.pubkey().as_ref()],
        &coordinator::ID,
    )
    .0;

    // Start the test runtime
    let program_context = program_test.start_with_context().await;
    let mut banks_client = program_context.banks_client.clone();

    // Freeze clock at a deterministic starting epoch for all tests.
    let mut clock: Clock = banks_client.get_sysvar::<Clock>().await.unwrap();
    let seconds = (STARTING_EPOCH * EPOCH_DURATION) as i64;
    clock.epoch = STARTING_EPOCH;
    clock.slot = STARTING_EPOCH;
    clock.unix_timestamp = seconds;
    clock.epoch_start_timestamp = seconds;
    program_context.set_sysvar(&clock);

    if init_mint {
        // Initialize CRNCH mint
        crate::utils::token::init_mint_account(&mut banks_client, &payer, &crnch_mint, 6).await;
    }

    if init_staking {
        // Initialize staking config
        // Use payer as it's set as the upgrade authority in the ProgramData account
        crate::staking_helpers::instructions::init_staking_config(
            &mut banks_client,
            &payer,
            crnch_mint.pubkey(),
            pool_config_pubkey,
        )
        .await
        .unwrap();
    }

    if init_coordinator {
        // Initialize coordinator config (requires a USDC mint, we'll use CRNCH for testing)
        crate::coordinator_helpers::instructions::init_coordinator_config(
            &mut banks_client,
            &payer,
            crnch_mint.pubkey(),
        )
        .await
        .unwrap();

        // Register the coordinator
        crate::coordinator_helpers::instructions::register_coordinator(
            &mut banks_client,
            &coordinator,
            "Test Coordinator".to_string(),
        )
        .await
        .unwrap();

        // Approve the coordinator
        crate::coordinator_helpers::instructions::approve_coordinator(
            &mut banks_client,
            &payer,
            &coordinator.pubkey(),
        )
        .await
        .unwrap();

        crate::coordinator_helpers::instructions::register_coordinator(
            &mut banks_client,
            &coordinator_2,
            "Test Coordinator 2".to_string(),
        )
        .await
        .unwrap();

        // Approve the second coordinator
        crate::coordinator_helpers::instructions::approve_coordinator(
            &mut banks_client,
            &payer,
            &coordinator_2.pubkey(),
        )
        .await
        .unwrap();
    }

    // Derive the slash custody ATA (owned by reward_program_authority, which is payer in tests)
    // Following Pyth's pattern: slash custody is separate from reward custody
    let slash_custody = get_associated_token_address(&payer.pubkey(), &crnch_mint.pubkey());

    // Derive the reward custody ATA (owned by pool_config PDA)
    let reward_custody = get_associated_token_address(&pool_config_pubkey, &crnch_mint.pubkey());

    if init_coordinator_pool {
        // Create the slash custody ATA before initializing the pool
        let _slash_custody_ata = crate::utils::token::create_associated_token_account(
            &mut banks_client,
            &payer,
            &payer.pubkey(), // reward_program_authority owns slash custody
            &crnch_mint.pubkey(),
        )
        .await;

        // Create the reward custody ATA
        let _reward_custody_ata = crate::utils::token::create_associated_token_account(
            &mut banks_client,
            &payer,
            &pool_config_pubkey, // pool_config PDA owns reward custody
            &crnch_mint.pubkey(),
        )
        .await;

        // Initialize coordinator pool
        crate::coordinator_pool::instructions::init_coordinator_pool(
            &mut banks_client,
            &payer,
            &pool_data,
            slash_custody,
            &emission_checkpoints_buffer,
            &address_index_map,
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
    }

    TestContext {
        banks_client,
        program_context,
        payer,
        slash_custody,
        reward_custody,
        crnch_mint,
        coordinator,
        coordinator_2,
        coordinator_pubkey,
        coordinator_2_pubkey,
        pool_data,
        emission_checkpoints_buffer,
        address_index_map,
        pool_config_pubkey,
        pool_data_pubkey,
        staking_config_pubkey,
    }
}
