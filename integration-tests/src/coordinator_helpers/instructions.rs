use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{AnchorSerialize, InstructionData, ToAccountMetas},
    coordinator::constants::{CONFIG_SEED, COORDINATOR_SEED},
    sha2::{Digest, Sha256},
    shared::constants::COORDINATOR_CRUNCHES_SEED,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

/// Initialize the coordinator config
///
/// This creates the coordinator config PDA which is required for registering coordinators.
///
/// Account structure:
/// - signer: The coordinator admin authority (payer)
/// - config: Coordinator config PDA (to be created)
/// - system_program: System program
pub async fn init_coordinator_config(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    usdc_mint: Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    // Derive config PDA
    let config = Pubkey::find_program_address(&[CONFIG_SEED.as_bytes()], &coordinator::ID).0;

    // Build the accounts using Anchor's ToAccountMetas trait
    let accounts = coordinator::accounts::InitConfig {
        signer: payer.pubkey(),
        config,
        system_program: system_program::ID,
    };

    // Create the config struct
    // Since we can't import CoordinatorConfig (it's private), we'll create it inline
    // We need to manually serialize it
    let mut config_data = vec![];
    0u8.serialize(&mut config_data).unwrap(); // bump
    payer.pubkey().serialize(&mut config_data).unwrap(); // coordinator_admin_authority
    Option::<Pubkey>::None.serialize(&mut config_data).unwrap(); // proposed_coordinator_admin_authority
    payer.pubkey().serialize(&mut config_data).unwrap(); // reward_program_authority
    payer.pubkey().serialize(&mut config_data).unwrap(); // slash_custody
    usdc_mint.serialize(&mut config_data).unwrap(); // usdc_mint
    5u8.serialize(&mut config_data).unwrap(); // burn_margin_percentage
    5u8.serialize(&mut config_data).unwrap(); // foundation_margin_percentage
    payer.pubkey().serialize(&mut config_data).unwrap(); // foundation_wallet
    payer.pubkey().serialize(&mut config_data).unwrap(); // burn_wallet
    (86400u32 * 30).serialize(&mut config_data).unwrap(); // claim_expiry_seconds

    // Build instruction data using Anchor's discriminator
    // The init_config function takes a CoordinatorConfig parameter
    let mut hasher = Sha256::new();
    hasher.update(b"global:init_config");
    let discriminator = &hasher.finalize()[..8];

    let mut data = discriminator.to_vec();
    data.extend_from_slice(&config_data);

    // Build the instruction
    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &[payer],
        "Init coordinator config",
    )
    .await
}

/// Register a coordinator
///
/// This creates a coordinator PDA account for the given signer.
///
/// Account structure:
/// - signer: The coordinator owner (payer)
/// - coordinator: Coordinator PDA (to be created)
/// - config: Coordinator config PDA
/// - system_program: System program
pub async fn register_coordinator(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    name: String,
) -> Result<Pubkey, Box<dyn std::error::Error>> {
    // Derive PDAs
    let config = Pubkey::find_program_address(&[CONFIG_SEED.as_bytes()], &coordinator::ID).0;

    let coordinator = Pubkey::find_program_address(
        &[COORDINATOR_SEED.as_bytes(), signer.pubkey().as_ref()],
        &coordinator::ID,
    )
    .0;

    // Build the accounts using Anchor's ToAccountMetas trait
    use anchor_lang::ToAccountMetas;
    let coordinator_crunches = Pubkey::find_program_address(
        &[COORDINATOR_CRUNCHES_SEED.as_bytes(), coordinator.as_ref()],
        &coordinator::ID,
    )
    .0;

    let accounts = coordinator::accounts::RegisterCoordinator {
        signer: signer.pubkey(),
        coordinator,
        coordinator_crunches,
        config,
        system_program: system_program::ID,
    };

    // Use Anchor's InstructionData trait to get the correct discriminator and data
    use anchor_lang::InstructionData;
    let data = coordinator::instruction::RegisterCoordinator { name }.data();

    // Build the instruction
    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        "Register coordinator",
    )
    .await?;

    Ok(coordinator)
}

/// Set coordinator crunches for a coordinator account (admin instruction)
///
/// This admin instruction allows setting or clearing the coordinator crunch list.
/// Requires admin authority to sign.
pub async fn set_coordinator_crunches(
    banks_client: &mut BanksClient,
    admin: &Keypair,
    coordinator_pubkey: &Pubkey,
    crunch_pubkeys: Vec<Pubkey>,
) -> Result<(), Box<dyn std::error::Error>> {
    // Derive PDAs
    let config = Pubkey::find_program_address(&[CONFIG_SEED.as_bytes()], &coordinator::ID).0;
    let coordinator_crunches = Pubkey::find_program_address(
        &[
            COORDINATOR_CRUNCHES_SEED.as_bytes(),
            coordinator_pubkey.as_ref(),
        ],
        &coordinator::ID,
    )
    .0;

    // Build the accounts - note: coordinator is now the PDA itself, not derived from owner
    let accounts = coordinator::accounts::SetCoordinatorCrunches {
        signer: admin.pubkey(),
        coordinator_crunches,
        config,
    };

    // Use Anchor's InstructionData trait
    let data = coordinator::instruction::SetCoordinatorCrunches {
        crunches: crunch_pubkeys,
    }
    .data();

    // Build the instruction
    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &admin.pubkey(),
        &[admin],
        "Set coordinator crunches",
    )
    .await
}
