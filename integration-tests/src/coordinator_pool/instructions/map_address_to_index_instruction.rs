use {
    crate::{
        coordinator_helpers::instructions::crunch_pda,
        coordinator_pool::{crunch_helper::started_crunch_account_data, pda as pool_pda},
        setup::{setup, SetupProps, TestContext},
        shared_helpers::pda as shared_pda,
        utils::helpers::{fetch_account_data, submit_transaction},
    },
    anchor_lang::{AnchorSerialize, Discriminator, InstructionData, ToAccountMetas},
    coordinator_pool::{
        accounts::MapAddressToNextIndex,
        state::{
            address_index_map::AddressIndexMapItem,
            coordinator_pool::{CoordinatorPoolData, DelegationState},
        },
    },
    shared::checkpoint::CheckpointClaimRecord,
    solana_program_test::BanksClient,
    solana_sdk::{
        account::{Account, AccountSharedData},
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

/// Calls the map_address_to_index instruction to register a cruncher
///
/// # Arguments
/// * `banks_client` - The test banks client
/// * `payer` - The coordinator's wallet keypair (signer, pays for accounts)
/// * `cruncher_wallet` - The cruncher's wallet address to map
/// * `crunch` - The crunch account pubkey
/// * `claim_record` - The CheckpointClaimRecord PDA (from shared program)
/// * `pool_config` - The CoordinatorPoolConfig PDA
/// * `coordinator_pool_data` - The CoordinatorPoolData account
/// * `address_index_map` - The AddressIndexMapper account
///
/// # PDA Derivations
/// This instruction creates/uses the following PDAs:
/// - Coordinator PDA: [COORDINATOR_SEED_CONSTANT, payer.pubkey()] @ shared::ID
/// - EpochClaimRecord: [EPOCH_CLAIM_RECORD, payer.pubkey(), cruncher_wallet] @ coordinator_pool::ID
/// - AddressIndexMapItem: [ADDRESS_INDEX_MAP_ITEM_SEED, cruncher_wallet] @ coordinator_pool::ID
///
/// # Note
/// The key insight is that EpochClaimRecord uses `payer.pubkey()` (coordinator wallet)
/// as the second seed, NOT the Coordinator PDA.
pub async fn map_address_to_index(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    cruncher_wallet: &Pubkey,
    crunch: &Pubkey,
    claim_record: &Pubkey,
    pool_config: &Pubkey,
    coordinator_pool_data: &Pubkey,
    address_index_map: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    // Derive the Coordinator PDA (from shared program)
    let (coordinator_pda, _) = shared_pda::coordinator_pda(&payer.pubkey());

    // Derive the EpochClaimRecord PDA - uses coordinator WALLET, not PDA!
    let (epoch_claim_record_pda, _) =
        pool_pda::epoch_claim_record_cruncher_pda(&payer.pubkey(), cruncher_wallet);

    // Derive the AddressIndexMapItem PDA
    let (address_index_map_item_pda, _) = pool_pda::address_index_map_item_pda(cruncher_wallet);

    let accounts = MapAddressToNextIndex {
        payer: payer.pubkey(),
        crunch: *crunch,
        payout_claim_record: *claim_record,
        coordinator: coordinator_pda,
        pool_config: *pool_config,
        coordinator_pool_data: *coordinator_pool_data,
        address_index_map: *address_index_map,
        address_index_map_item: address_index_map_item_pda,
        epoch_claim_record: epoch_claim_record_pda,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::MapAddressToNextIndex {
        address: *cruncher_wallet,
    };

    let account_metas = accounts.to_account_metas(None);

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: account_metas,
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &[payer],
        "Map address to index",
    )
    .await
}

/// Helper to setup the test environment for map_address_to_index
///
/// This is used in integration tests to prepare all necessary accounts
pub struct MapAddressTestSetup {
    pub coordinator_pda: Pubkey,
    pub epoch_claim_record_pda: Pubkey,
    pub address_index_map_item_pda: Pubkey,
}

pub fn derive_map_address_pdas(
    coordinator_wallet: &Pubkey,
    cruncher_wallet: &Pubkey,
) -> MapAddressTestSetup {
    let (coordinator_pda, _) = shared_pda::coordinator_pda(coordinator_wallet);

    let (epoch_claim_record_pda, _) =
        pool_pda::epoch_claim_record_cruncher_pda(coordinator_wallet, cruncher_wallet);

    let (address_index_map_item_pda, _) = pool_pda::address_index_map_item_pda(cruncher_wallet);

    MapAddressTestSetup {
        coordinator_pda,
        epoch_claim_record_pda,
        address_index_map_item_pda,
    }
}

// Test helper structures and functions for map_address_to_next_index tests

pub struct MapAddressEnv {
    pub ctx: TestContext,
    pub cruncher_wallet: Keypair,
    pub crunch_pubkey: Pubkey,
    pub claim_record_pubkey: Pubkey,
}

pub struct MapperSnapshot {
    pub next_index: u32,
    pub stored_index: u32,
    pub stored_address: Pubkey,
    pub map_item: AddressIndexMapItem,
}

impl MapAddressEnv {
    pub fn set_crunch_owner(&mut self, owner: &Pubkey) {
        let account = started_crunch_account_data(owner);
        self.ctx
            .program_context
            .set_account(&self.crunch_pubkey, &AccountSharedData::from(account));
    }

    pub fn set_claim_record(&mut self, cruncher: Pubkey, crunch: Pubkey) {
        let (cruncher_pda, _cruncher_bump) = shared_pda::cruncher_pda(&cruncher);
        let (claim_record_pda, claim_record_bump) =
            shared_pda::checkpoint_claim_record_pda(&crunch, &cruncher_pda);

        let record = CheckpointClaimRecord {
            crunch,
            cruncher_index: 0,
            checkpoint_index: 0,
            bump: claim_record_bump,
        };

        let mut data = Vec::new();
        data.extend_from_slice(&CheckpointClaimRecord::DISCRIMINATOR);
        record.serialize(&mut data).unwrap();

        let account = Account {
            lamports: 1_000_000,
            data,
            owner: shared::ID,
            executable: false,
            rent_epoch: 0,
        };

        self.ctx
            .program_context
            .set_account(&claim_record_pda, &AccountSharedData::from(account));
        self.claim_record_pubkey = claim_record_pda;
    }
}

pub async fn setup_map_address_env() -> MapAddressEnv {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: false,
        init_staking: true, // Need staking config for coordinator pool initialization
        init_mint: true,    // Need mint for coordinator pool token accounts
    })
    .await;

    // Initialize coordinator config, register, and approve the coordinator
    let coordinator_wallet = ctx.coordinator.pubkey();
    crate::coordinator_helpers::instructions::init_coordinator_config(
        &mut ctx.banks_client,
        &ctx.payer,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    crate::coordinator_helpers::instructions::register_coordinator(
        &mut ctx.banks_client,
        &ctx.coordinator,
        "test_coordinator".to_string(),
    )
    .await
    .unwrap();

    // Approve the coordinator so it can be used in the pool
    crate::coordinator_helpers::instructions::approve_coordinator(
        &mut ctx.banks_client,
        &ctx.payer,
        &coordinator_wallet,
    )
    .await
    .unwrap();

    // Add coordinator to pool and inject stake to make them "active"
    // This is required by the CoordinatorNotActive check in map_address_to_index
    inject_coordinator_into_pool(&mut ctx, &coordinator_wallet, 200_000_000, 200_000_000).await;

    let cruncher_wallet = Keypair::new();
    let coordinator_wallet = ctx.coordinator.pubkey();
    let (coordinator_pda, _) = shared_pda::coordinator_pda(&coordinator_wallet);

    // Create crunch account
    let crunch_name = "test_crunch";
    let crunch_pubkey = crunch_pda(crunch_name);
    let crunch_account = started_crunch_account_data(&coordinator_pda);
    ctx.program_context
        .set_account(&crunch_pubkey, &AccountSharedData::from(crunch_account));

    // Create checkpoint claim record
    let (cruncher_pda, _) = shared_pda::cruncher_pda(&cruncher_wallet.pubkey());
    let (claim_record_pda, claim_record_bump) =
        shared_pda::checkpoint_claim_record_pda(&crunch_pubkey, &cruncher_pda);

    let record = CheckpointClaimRecord {
        crunch: crunch_pubkey,
        cruncher_index: 0,
        checkpoint_index: 0,
        bump: claim_record_bump,
    };

    let mut data = Vec::new();
    data.extend_from_slice(&CheckpointClaimRecord::DISCRIMINATOR);
    record.serialize(&mut data).unwrap();

    let account = Account {
        lamports: 1_000_000,
        data,
        owner: shared::ID,
        executable: false,
        rent_epoch: 0,
    };

    ctx.program_context
        .set_account(&claim_record_pda, &AccountSharedData::from(account));

    MapAddressEnv {
        ctx,
        cruncher_wallet,
        crunch_pubkey,
        claim_record_pubkey: claim_record_pda,
    }
}

pub async fn invoke_map_address(env: &mut MapAddressEnv) -> Result<(), Box<dyn std::error::Error>> {
    map_address_to_index(
        &mut env.ctx.banks_client,
        &env.ctx.coordinator,
        &env.cruncher_wallet.pubkey(),
        &env.crunch_pubkey,
        &env.claim_record_pubkey,
        &env.ctx.pool_config_pubkey,
        &env.ctx.pool_data.pubkey(),
        &env.ctx.address_index_map.pubkey(),
    )
    .await
}

pub async fn fetch_mapper_snapshot(env: &mut MapAddressEnv) -> MapperSnapshot {
    // AddressIndexMapper is too large for stack allocation, so we read the account
    // data manually and only extract the next_index field
    let mapper_account = env
        .ctx
        .banks_client
        .get_account(env.ctx.address_index_map.pubkey())
        .await
        .unwrap()
        .expect("AddressIndexMapper account should exist");

    // Skip 8-byte discriminator and read the next_index (u32)
    let next_index = u32::from_le_bytes([
        mapper_account.data[8],
        mapper_account.data[9],
        mapper_account.data[10],
        mapper_account.data[11],
    ]);

    let (map_item_pda, _) = pool_pda::address_index_map_item_pda(&env.cruncher_wallet.pubkey());
    let map_item: AddressIndexMapItem =
        fetch_account_data(&mut env.ctx.banks_client, &map_item_pda).await;

    MapperSnapshot {
        next_index,
        stored_index: map_item.index,
        stored_address: map_item.address,
        map_item,
    }
}

/// Injects a coordinator into the pool data account with the specified stake amounts.
/// This directly modifies the pool data account to add the coordinator and set their stake.
async fn inject_coordinator_into_pool(
    ctx: &mut TestContext,
    coordinator: &Pubkey,
    delegated_stake: u64,
    self_stake: u64,
) {
    let mut account = ctx
        .banks_client
        .get_account(ctx.pool_data_pubkey)
        .await
        .unwrap()
        .expect("pool data account should exist");

    let offset = 8; // Skip discriminator
    let size = std::mem::size_of::<CoordinatorPoolData>();
    assert!(
        account.data.len() >= offset + size,
        "unexpected pool data size"
    );

    let slice = &mut account.data[offset..offset + size];
    let pool_data: &mut CoordinatorPoolData =
        unsafe { &mut *(slice.as_mut_ptr() as *mut CoordinatorPoolData) };

    // Find the first empty slot or add at the end
    let mut coordinator_index = None;
    for (i, existing) in pool_data.coordinators.iter().enumerate() {
        if *existing == Pubkey::default() {
            coordinator_index = Some(i);
            break;
        }
    }
    let idx = coordinator_index.expect("no empty coordinator slot available");

    // Add the coordinator
    pool_data.coordinators[idx] = *coordinator;
    pool_data.del_state[idx] = DelegationState {
        total_delegation: delegated_stake,
        delta_delegation: 0,
    };
    pool_data.self_del_state[idx] = DelegationState {
        total_delegation: self_stake,
        delta_delegation: 0,
    };

    ctx.program_context
        .set_account(&ctx.pool_data_pubkey, &AccountSharedData::from(account));
}
