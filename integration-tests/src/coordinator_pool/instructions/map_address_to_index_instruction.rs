use {
    crate::{
        coordinator_pool::{
            crunch_helper::started_crunch_account_data,
            helpers::create_coordinator_pool_data_with_active_coordinator,
        },
        utils::helpers::submit_transaction,
    },
    anchor_lang::{
        solana_program::hash::hashv, AccountDeserialize, AccountSerialize, InstructionData,
        ToAccountMetas,
    },
    coordinator_pool::{
        accounts::MapAddressToNextIndex,
        constants::{ADDRESS_INDEX_MAP_ITEM_SEED, COORDINATOR_POOL_CONFIG, EPOCH_CLAIM_RECORD},
        state::{
            address_index_map::{AddressIndexMapItem, AddressIndexMapper, MAX_ADDRESS_INDICES},
            config::CoordinatorPoolConfig,
        },
    },
    shared::{
        checkpoint::CheckpointClaimRecord,
        constants::{
            CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, COORDINATOR_SEED_CONSTANT,
            CRUNCHER_SEED_CONSTANT,
        },
        coordinator::{Coordinator, CoordinatorState},
        ID as SHARED_ID,
    },
    solana_program_test::{ProgramTest, ProgramTestContext},
    solana_sdk::{
        account::{Account, AccountSharedData},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
    std::{convert::TryFrom, mem::size_of},
};

pub struct MapAddressTestEnv {
    pub context: ProgramTestContext,
    pub payer: Keypair,
    pub cruncher_wallet: Keypair,
    pub crunch_pubkey: Pubkey,
    pub claim_record_pubkey: Pubkey,
    pub claim_record_lamports: u64,
    pub coordinator_pubkey: Pubkey,
    pub pool_config_pubkey: Pubkey,
    pub address_index_map_pubkey: Pubkey,
    pub address_index_map_item_pubkey: Pubkey,
    pub epoch_claim_record_pubkey: Pubkey,
}

impl MapAddressTestEnv {
    pub fn banks_client(&mut self) -> &mut solana_program_test::BanksClient {
        &mut self.context.banks_client
    }

    pub fn set_crunch_owner(&mut self, coordinator: &Pubkey) {
        let account = started_crunch_account_data(&coordinator);
        self.context
            .set_account(&self.crunch_pubkey, &AccountSharedData::from(account));
    }

    pub fn set_claim_record(&mut self, cruncher_wallet: Pubkey, crunch: Pubkey) {
        // Derive the cruncher PDA from the cruncher wallet
        let (cruncher_address, _) = Pubkey::find_program_address(
            &[CRUNCHER_SEED_CONSTANT.as_bytes(), cruncher_wallet.as_ref()],
            &SHARED_ID,
        );

        // Derive the claim record PDA
        let (claim_record_pubkey, _) = Pubkey::find_program_address(
            &[
                CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT.as_bytes(),
                crunch.as_ref(),
                cruncher_address.as_ref(),
            ],
            &SHARED_ID,
        );

        let claim_record = CheckpointClaimRecord {
            cruncher_index: 0,
            crunch,
            checkpoint_index: 0,
            bump: 0,
        };
        let mut data = Vec::new();
        claim_record.try_serialize(&mut data).unwrap();
        let account = Account {
            lamports: self.claim_record_lamports,
            data,
            owner: SHARED_ID,
            executable: false,
            rent_epoch: 0,
        };
        self.context
            .set_account(&claim_record_pubkey, &AccountSharedData::from(account));

        // Update the stored claim_record_pubkey so tests use the new one
        self.claim_record_pubkey = claim_record_pubkey;
    }
}

pub async fn setup_map_address_env() -> MapAddressTestEnv {
    let manifest_dir = env!("CARGO_MANIFEST_DIR");
    let deploy_dir = format!("{}/../target/deploy", manifest_dir);
    std::env::set_var("SBF_OUT_DIR", &deploy_dir);

    let mut program_test = ProgramTest::default();
    program_test.prefer_bpf(true);
    program_test.add_program("coordinator_pool", coordinator_pool::ID, None);

    let rent = solana_sdk::rent::Rent::default();

    let payer = Keypair::new();
    program_test.add_account(
        payer.pubkey(),
        Account {
            lamports: 10_000_000_000,
            data: vec![],
            owner: system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    let cruncher_wallet = Keypair::new();
    program_test.add_account(
        cruncher_wallet.pubkey(),
        Account {
            lamports: 10_000_000_000,
            data: vec![],
            owner: system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    let (coordinator_pubkey, coordinator_bump) = Pubkey::find_program_address(
        &[
            COORDINATOR_SEED_CONSTANT.as_bytes(),
            payer.pubkey().as_ref(),
        ],
        &SHARED_ID,
    );
    let coordinator_account = Coordinator {
        state: CoordinatorState::Approved,
        owner: payer.pubkey(),
        bump: coordinator_bump,
        name: "test-coordinator".to_string(),
    };
    let mut coordinator_data = Vec::new();
    coordinator_account
        .try_serialize(&mut coordinator_data)
        .unwrap();
    program_test.add_account(
        coordinator_pubkey,
        Account {
            lamports: rent.minimum_balance(coordinator_data.len()),
            data: coordinator_data,
            owner: SHARED_ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    let crunch = Keypair::new();
    let account = started_crunch_account_data(&coordinator_pubkey);
    program_test.add_account(crunch.pubkey(), account);

    // Derive the cruncher PDA from the cruncher wallet
    let (cruncher_address, _cruncher_bump) = Pubkey::find_program_address(
        &[
            CRUNCHER_SEED_CONSTANT.as_bytes(),
            cruncher_wallet.pubkey().as_ref(),
        ],
        &SHARED_ID,
    );

    // Derive the claim record PDA
    let (claim_record_pubkey, _claim_record_bump) = Pubkey::find_program_address(
        &[
            CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT.as_bytes(),
            crunch.pubkey().as_ref(),
            cruncher_address.as_ref(),
        ],
        &SHARED_ID,
    );

    let checkpoint_claim_record = CheckpointClaimRecord {
        cruncher_index: 0,
        crunch: crunch.pubkey(),
        checkpoint_index: 0,
        bump: 0,
    };
    let mut claim_record_data = Vec::new();
    checkpoint_claim_record
        .try_serialize(&mut claim_record_data)
        .unwrap();
    let claim_record_lamports = rent.minimum_balance(claim_record_data.len());
    program_test.add_account(
        claim_record_pubkey,
        Account {
            lamports: claim_record_lamports,
            data: claim_record_data,
            owner: SHARED_ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    let address_index_map = Keypair::new();
    let mapper_size = 8 + size_of::<AddressIndexMapper>();
    let mut mapper_data = vec![0u8; mapper_size];
    let discriminator = hashv(&[b"account:AddressIndexMapper"]);
    mapper_data[..8].copy_from_slice(&discriminator.to_bytes()[..8]);
    program_test.add_account(
        address_index_map.pubkey(),
        Account {
            lamports: rent.minimum_balance(mapper_size),
            data: mapper_data,
            owner: coordinator_pool::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    // Create coordinator pool data account with the coordinator registered and active
    let coordinator_pool_data_keypair = create_coordinator_pool_data_with_active_coordinator(
        &mut program_test,
        &rent,
        payer.pubkey(),
    );

    let (pool_config_pubkey, _) =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID);
    let pool_config = CoordinatorPoolConfig {
        coordinator_pool_data: coordinator_pool_data_keypair.pubkey(),
        emission_checkpoints_buffer: Pubkey::new_unique(),
        address_index_map: address_index_map.pubkey(),
        reward_program_authority: payer.pubkey(),
        proposed_reward_program_authority: None,
        crnch_mint: Pubkey::new_unique(),
        base_emission: 0,
        slash_custody: Pubkey::new_unique(),
        coordinator_min_activation_selfstake: 0,
        coordinator_min_active_stake: 0,
        coordinator_max_effective_stake: 0,
        coordinator_fund_pct: 0,
        staker_fund_pct: 0,
    };
    let mut pool_config_data = Vec::new();
    pool_config.try_serialize(&mut pool_config_data).unwrap();
    program_test.add_account(
        pool_config_pubkey,
        Account {
            lamports: rent.minimum_balance(pool_config_data.len()),
            data: pool_config_data,
            owner: coordinator_pool::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    let context = program_test.start_with_context().await;
    let (address_index_map_item_pubkey, _) = Pubkey::find_program_address(
        &[
            ADDRESS_INDEX_MAP_ITEM_SEED.as_bytes(),
            cruncher_wallet.pubkey().as_ref(),
        ],
        &coordinator_pool::ID,
    );
    let (epoch_claim_record_pubkey, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD.as_bytes(),
            coordinator_pubkey.as_ref(),
            cruncher_wallet.pubkey().as_ref(),
        ],
        &coordinator_pool::ID,
    );

    MapAddressTestEnv {
        context,
        payer,
        cruncher_wallet,
        crunch_pubkey: crunch.pubkey(),
        claim_record_pubkey,
        claim_record_lamports,
        coordinator_pubkey,
        pool_config_pubkey,
        address_index_map_pubkey: address_index_map.pubkey(),
        address_index_map_item_pubkey,
        epoch_claim_record_pubkey,
    }
}

pub async fn invoke_map_address(
    env: &mut MapAddressTestEnv,
) -> Result<(), Box<dyn std::error::Error>> {
    // Fetch the coordinator_pool_data pubkey from pool_config
    let pool_config_pubkey = env.pool_config_pubkey;
    let pool_config_account = env
        .banks_client()
        .get_account(pool_config_pubkey)
        .await
        .unwrap()
        .expect("pool_config");
    let mut pool_config_data_slice = pool_config_account.data.as_slice();
    let pool_config = CoordinatorPoolConfig::try_deserialize(&mut pool_config_data_slice).unwrap();

    let ix = {
        let accounts = MapAddressToNextIndex {
            payer: env.payer.pubkey(),
            crunch: env.crunch_pubkey,
            payout_claim_record: env.claim_record_pubkey,
            coordinator: env.coordinator_pubkey,
            pool_config: env.pool_config_pubkey,
            coordinator_pool_data: pool_config.coordinator_pool_data,
            address_index_map: env.address_index_map_pubkey,
            address_index_map_item: env.address_index_map_item_pubkey,
            epoch_claim_record: env.epoch_claim_record_pubkey,
            system_program: system_program::ID,
        };
        let data = coordinator_pool::instruction::MapAddressToNextIndex {
            address: env.cruncher_wallet.pubkey(),
        }
        .data();
        solana_sdk::instruction::Instruction {
            program_id: coordinator_pool::ID,
            accounts: accounts.to_account_metas(None),
            data,
        }
    };

    let payer_clone = Keypair::try_from(env.payer.to_bytes().as_slice()).unwrap();
    let payer_pubkey = payer_clone.pubkey();
    submit_transaction(
        env.banks_client(),
        &[ix],
        &payer_pubkey,
        &[&payer_clone],
        "map_address_to_next_index",
    )
    .await
}

pub struct MapperSnapshot {
    pub next_index: u32,
    pub stored_index: u32,
    pub stored_address: Pubkey,
    pub map_item: AddressIndexMapItem,
}

pub async fn fetch_mapper_snapshot(env: &mut MapAddressTestEnv) -> MapperSnapshot {
    let mapper_pubkey = env.address_index_map_pubkey;
    let mapper_account = env
        .banks_client()
        .get_account(mapper_pubkey)
        .await
        .unwrap()
        .expect("address index mapper");
    let data = mapper_account.data;
    let offset = 8;
    let next_index = u32::from_le_bytes(data[offset..offset + 4].try_into().unwrap());
    let indices_start = offset + 4;
    let stored_index =
        u32::from_le_bytes(data[indices_start..indices_start + 4].try_into().unwrap());
    let addresses_start = indices_start + 4 * MAX_ADDRESS_INDICES;
    let stored_address = Pubkey::new_from_array(
        data[addresses_start..addresses_start + 32]
            .try_into()
            .unwrap(),
    );

    let map_item_pubkey = env.address_index_map_item_pubkey;
    let item_account_data = env
        .banks_client()
        .get_account(map_item_pubkey)
        .await
        .unwrap()
        .expect("map item");
    let mut data_slice = item_account_data.data.as_slice();
    let map_item = AddressIndexMapItem::try_deserialize(&mut data_slice).unwrap();

    MapperSnapshot {
        next_index,
        stored_index,
        stored_address,
        map_item,
    }
}
