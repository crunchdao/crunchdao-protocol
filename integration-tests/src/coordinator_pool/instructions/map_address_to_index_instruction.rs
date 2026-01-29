use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::{
        accounts::MapAddressToNextIndex,
        constants::{ADDRESS_INDEX_MAP_ITEM_SEED, EPOCH_CLAIM_RECORD},
    },
    shared::constants::COORDINATOR_SEED_CONSTANT,
    solana_program_test::BanksClient,
    solana_sdk::{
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
    address_index_map: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    // Derive the Coordinator PDA (from shared program)
    let (coordinator_pda, _) = Pubkey::find_program_address(
        &[
            COORDINATOR_SEED_CONSTANT.as_bytes(),
            payer.pubkey().as_ref(),
        ],
        &shared::ID,
    );

    // Derive the EpochClaimRecord PDA - uses coordinator WALLET, not PDA!
    let (epoch_claim_record_pda, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD.as_bytes(),
            payer.pubkey().as_ref(), // ← Coordinator WALLET (not PDA!)
            cruncher_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    // Derive the AddressIndexMapItem PDA
    let (address_index_map_item_pda, _) = Pubkey::find_program_address(
        &[
            ADDRESS_INDEX_MAP_ITEM_SEED.as_bytes(),
            cruncher_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    let accounts = MapAddressToNextIndex {
        payer: payer.pubkey(),
        crunch: *crunch,
        payout_claim_record: *claim_record,
        coordinator: coordinator_pda,
        pool_config: *pool_config,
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
    let (coordinator_pda, _) = Pubkey::find_program_address(
        &[
            COORDINATOR_SEED_CONSTANT.as_bytes(),
            coordinator_wallet.as_ref(),
        ],
        &shared::ID,
    );

    let (epoch_claim_record_pda, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD.as_bytes(),
            coordinator_wallet.as_ref(),
            cruncher_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    let (address_index_map_item_pda, _) = Pubkey::find_program_address(
        &[
            ADDRESS_INDEX_MAP_ITEM_SEED.as_bytes(),
            cruncher_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    MapAddressTestSetup {
        coordinator_pda,
        epoch_claim_record_pda,
        address_index_map_item_pda,
    }
}
