use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator::constants::{CONFIG_SEED, COORDINATOR_SEED, SMP_HOTKEY},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

/// Register a coordinator
///
/// This creates a coordinator PDA account for the given signer.
///
/// Account structure:
/// - signer: The coordinator owner (payer)
/// - coordinator: Coordinator PDA (to be created)
/// - smp_hotkey: SMP hotkey PDA (to be created)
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

    let smp_hotkey = Pubkey::find_program_address(
        &[SMP_HOTKEY.as_bytes(), signer.pubkey().as_ref()],
        &coordinator::ID,
    )
    .0;

    // Generate a new hotkey
    let hotkey = Pubkey::new_unique();

    // Build the accounts using Anchor's ToAccountMetas trait
    let accounts = coordinator::accounts::RegisterCoordinator {
        signer: signer.pubkey(),
        coordinator,
        smp_hotkey,
        config,
        system_program: system_program::ID,
    };

    // Use Anchor's InstructionData trait to get the correct discriminator and data
    let data = coordinator::instruction::RegisterCoordinator { name, hotkey }.data();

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
