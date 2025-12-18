use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{AnchorSerialize, ToAccountMetas},
    coordinator::constants::CONFIG_SEED,
    sha2::{Digest, Sha256},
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
