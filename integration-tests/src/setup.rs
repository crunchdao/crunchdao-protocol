use {
    anchor_lang::{AccountSerialize, Space},
    coordinator::constants::COORDINATOR_SEED,
    coordinator_pool::constants::COORDINATOR_POOL_CONFIG,
    shared::{
        constants::COORDINATOR_CRUNCHES_SEED,
        coordinator::CoordinatorCrunches,
    },
    solana_program::rent::Rent,
    solana_program_test::{BanksClient, ProgramTest, ProgramTestContext},
    solana_sdk::{
        account::Account,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    spl_associated_token_account::get_associated_token_address,
    staking::constants::STAKING_CONFIG_SEED,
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
    let manifest_dir = env!("CARGO_MANIFEST_DIR");
    let deploy_dir = format!("{}/../target/deploy", manifest_dir);
    std::env::set_var("SBF_OUT_DIR", &deploy_dir);

    let mut program_test = ProgramTest::default();

    // Add programs - they will be loaded from SBF_OUT_DIR
    program_test.add_program("coordinator_pool", coordinator_pool::ID, None);

    program_test.add_program("staking", staking::ID, None);

    program_test.add_program("coordinator", coordinator::ID, None);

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
        &[COORDINATOR_SEED.as_bytes(), coordinator.pubkey().as_ref()],
        &coordinator::ID,
    )
    .0;

    let coordinator_crunches_pubkey = Pubkey::find_program_address(
        &[
            COORDINATOR_CRUNCHES_SEED.as_bytes(),
            coordinator_pubkey.as_ref(),
        ],
        &coordinator::ID,
    )
    .0;

    let coordinator_2_crunches_pubkey = Pubkey::find_program_address(
        &[
            COORDINATOR_CRUNCHES_SEED.as_bytes(),
            coordinator_2_pubkey.as_ref(),
        ],
        &coordinator::ID,
    )
    .0;

    let rent = Rent::default();
    let crunches_space = 8 + CoordinatorCrunches::INIT_SPACE;
    let crunches_lamports = rent.minimum_balance(crunches_space);

    let mut coordinator_crunches_data = Vec::with_capacity(crunches_space);
    CoordinatorCrunches {
        coordinator: coordinator_pubkey,
        crunches: Vec::new(),
    }
    .try_serialize(&mut coordinator_crunches_data)
    .unwrap();
    coordinator_crunches_data.resize(crunches_space, 0);

    program_test.add_account(
        coordinator_crunches_pubkey,
        Account {
            lamports: crunches_lamports,
            data: coordinator_crunches_data,
            owner: coordinator::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    let mut coordinator_2_crunches_data = Vec::with_capacity(crunches_space);
    CoordinatorCrunches {
        coordinator: coordinator_2_pubkey,
        crunches: Vec::new(),
    }
    .try_serialize(&mut coordinator_2_crunches_data)
    .unwrap();
    coordinator_2_crunches_data.resize(crunches_space, 0);

    program_test.add_account(
        coordinator_2_crunches_pubkey,
        Account {
            lamports: crunches_lamports,
            data: coordinator_2_crunches_data,
            owner: coordinator::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    // Start the test runtime
    let program_context = program_test.start_with_context().await;
    let mut banks_client = program_context.banks_client.clone();

    if init_mint {
        // Initialize CRNCH mint
        crate::utils::token::init_mint_account(&mut banks_client, &payer, &crnch_mint, 6).await;
    }

    if init_staking {
        // Initialize staking config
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

        crate::coordinator_helpers::instructions::register_coordinator(
            &mut banks_client,
            &coordinator_2,
            "Test Coordinator 2".to_string(),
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
