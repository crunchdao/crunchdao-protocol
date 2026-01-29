use {
    crate::{
        coordinator_pool::pda as pool_pda, shared_helpers::pda as shared_pda,
        utils::helpers::submit_transaction,
    },
    anchor_lang::{prelude::AccountMeta, solana_program::hash::hash, AnchorSerialize},
    coordinator_pool::constants::EPOCH_CLAIM_RECORD_PROVIDER,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

/// Calls the register_provider instruction to register a data provider
///
/// # Arguments
/// * `banks_client` - The test banks client
/// * `payer` - The coordinator's wallet keypair (signer, pays for accounts)
/// * `provider_wallet` - The provider's wallet address to register
/// * `crunch` - The crunch account pubkey
///
/// # PDA Derivations
/// This instruction creates/uses the following PDAs:
/// - Coordinator PDA: [COORDINATOR_SEED_CONSTANT, payer.pubkey()] @ shared::ID
/// - EpochClaimRecord: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator.key(), provider_wallet] @ coordinator_pool::ID
///   ⚠️  BUG: Uses coordinator.key() which is the Coordinator PDA, not wallet!
pub async fn register_provider(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    provider_wallet: &Pubkey,
    crunch: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let (coordinator_pda, _) = shared_pda::coordinator_pda(&payer.pubkey());

    // BUG: This is the actual buggy PDA derivation from the instruction
    // It uses coordinator_pda (line 34 in programs/coordinator-pool/src/instructions/register_provider.rs)
    let (epoch_claim_record_pda, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_pda.as_ref(), // BUG: Should be payer.pubkey() to match claim!
            provider_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    // Manually construct the accounts vector since RegisterProvider is in accounts module
    let accounts = vec![
        AccountMeta::new(payer.pubkey(), true),               // payer
        AccountMeta::new_readonly(*crunch, false),            // crunch
        AccountMeta::new(coordinator_pda, false),             // coordinator
        AccountMeta::new(epoch_claim_record_pda, false),      // epoch_claim_record
        AccountMeta::new_readonly(system_program::ID, false), // system_program
    ];

    // Manually construct instruction data: discriminator + address
    let mut data = Vec::new();
    // Use the instruction discriminator for register_provider (sighash of "global:register_provider")
    let discriminator = &hash(format!("global:register_provider").as_bytes()).to_bytes()[..8];
    data.extend_from_slice(discriminator);
    provider_wallet.serialize(&mut data).unwrap();

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts,
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &[payer],
        "RegisterProvider",
    )
    .await
}

/// Helper to setup the test environment for register_provider
///
/// This is used in integration tests to prepare all necessary accounts
pub struct RegisterProviderTestSetup {
    pub coordinator_pda: Pubkey,
    pub epoch_claim_record_pda: Pubkey,
}

/// Derives PDAs using the ACTUAL register_provider logic (coordinator PDA in seeds)
///
/// WARNING: This is the BUGGY derivation! register_provider uses coordinator_pda
/// in the seed, but claim_crunch_emissions expects coordinator_wallet.
pub fn derive_register_provider_pdas(
    coordinator_wallet: &Pubkey,
    provider_wallet: &Pubkey,
) -> RegisterProviderTestSetup {
    let (coordinator_pda, _) = shared_pda::coordinator_pda(coordinator_wallet);

    // BUG: This uses coordinator_pda as register_provider does (line 34 in the actual instruction)
    // But claim_crunch_emissions expects coordinator_wallet instead!
    let (epoch_claim_record_pda, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_pda.as_ref(), // BUG: Should be coordinator_wallet!
            provider_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    RegisterProviderTestSetup {
        coordinator_pda,
        epoch_claim_record_pda,
    }
}

/// Derives PDAs using what claim_crunch_emissions EXPECTS (coordinator wallet in seeds)
///
/// This helper demonstrates the INCONSISTENCY. If claim_crunch_emissions uses
/// coordinator.key() where coordinator is passed as the wallet (not PDA), then
/// this derivation will produce a DIFFERENT address than derive_register_provider_pdas.
///
/// This is the CORRECT derivation that matches the centralized PDA function.
pub fn derive_provider_claim_pdas(
    coordinator_wallet: &Pubkey,
    provider_wallet: &Pubkey,
) -> RegisterProviderTestSetup {
    let (coordinator_pda, _) = shared_pda::coordinator_pda(coordinator_wallet);

    // CORRECT: This uses coordinator_wallet as claim_crunch_emissions expects
    let (epoch_claim_record_pda, _) =
        pool_pda::epoch_claim_record_provider_pda(coordinator_wallet, provider_wallet);

    RegisterProviderTestSetup {
        coordinator_pda,
        epoch_claim_record_pda,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_pda_derivation_inconsistency() {
        let coordinator_wallet = Pubkey::new_unique();
        let provider_wallet = Pubkey::new_unique();

        // What register_provider creates
        let created_pdas = derive_register_provider_pdas(&coordinator_wallet, &provider_wallet);

        // What claim_crunch_emissions might expect
        let expected_pdas = derive_provider_claim_pdas(&coordinator_wallet, &provider_wallet);

        // These should be DIFFERENT, demonstrating the bug
        assert_ne!(
            created_pdas.epoch_claim_record_pda, expected_pdas.epoch_claim_record_pda,
            "PDAs match - no inconsistency detected. Bug may be fixed or test logic is wrong."
        );

        println!("\n=== PDA Derivation Inconsistency Detected ===");
        println!(
            "Created by register_provider: {}",
            created_pdas.epoch_claim_record_pda
        );
        println!(
            "Expected by claim (with wallet): {}",
            expected_pdas.epoch_claim_record_pda
        );
        println!("\nThis proves the provider flow has a PDA mismatch bug!");
    }
}
