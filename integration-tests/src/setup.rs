use {
    coordinator_pool::constants::COORDINATOR_POOL_CONFIG,
    solana_program_test::{BanksClient, ProgramTest},
    solana_sdk::{
        account::Account, pubkey::Pubkey, signature::{Keypair, Signer},
    },
    staking::constants::STAKING_CONFIG_SEED,
};

pub const STARTING_EPOCH: u64 = 1;

pub struct TestContext {
    pub banks_client: BanksClient,
    pub payer: Keypair,
    pub crnch_mint: Keypair,
    pub coordinator: Keypair,
    pub pool_data: Keypair,
    pub pool_config_pubkey: Pubkey,
    pub pool_data_pubkey: Pubkey,
    pub staking_config_pubkey: Pubkey,
}

pub struct SetupProps {
    pub init_coordinator_pool: bool,
    pub init_staking: bool,
    pub init_mint: bool,
}

pub async fn setup(props: SetupProps) -> TestContext {
    let SetupProps {
        init_coordinator_pool,
        init_staking,
        init_mint,
    } = props;

    // Create a new program test
    let mut program_test = ProgramTest::default();

    // Add the coordinator-pool program from compiled .so file
    program_test.add_program(
        "coordinator_pool",
        coordinator_pool::ID,
        None, // Use default BPF loader - will load from ../target/deploy/coordinator_pool.so
    );

    // Add the staking program
    program_test.add_program(
        "staking",
        staking::ID,
        None, // Will load from ../target/deploy/staking.so
    );

    // Create keypairs
    let payer = Keypair::new();
    let crnch_mint = Keypair::new();
    let coordinator = Keypair::new();
    let pool_data = Keypair::new();

    // Fund the payer account
    program_test.add_account(
        payer.pubkey(),
        Account {
            lamports: 100_000_000_000,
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

    // Derive PDAs
    let pool_config_pubkey = Pubkey::find_program_address(
        &[COORDINATOR_POOL_CONFIG.as_bytes()],
        &coordinator_pool::ID,
    )
    .0;

    let pool_data_pubkey = pool_data.pubkey();

    let staking_config_pubkey =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    // Start the test runtime
    let (mut banks_client, _payer_from_test, _recent_blockhash) = program_test.start().await;

    if init_mint {
        // Initialize CRNCH mint
        crate::utils::token::init_mint_account(
            &mut banks_client,
            &payer,
            &crnch_mint,
            6,
        ).await;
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

    if init_coordinator_pool {
        // Initialize coordinator pool
        crate::coordinator_pool::instructions::init_coordinator_pool(
            &mut banks_client,
            &payer,
            &pool_data,
            crnch_mint.pubkey(),
            100_000, // min_coordinator_activation_amount
        )
        .await
        .unwrap();
    }

    TestContext {
        banks_client,
        payer,
        crnch_mint,
        coordinator,
        pool_data,
        pool_config_pubkey,
        pool_data_pubkey,
        staking_config_pubkey,
    }
}
