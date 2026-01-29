use {
    crate::{
        coordinator_pool::pda as pool_pda, shared_helpers::pda as shared_pda,
        utils::helpers::submit_transaction,
    },
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::{accounts::RegisterProvider, constants::EPOCH_CLAIM_RECORD_PROVIDER},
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
/// - EpochClaimRecord: [EPOCH_CLAIM_RECORD_PROVIDER, payer.key(), provider_wallet] @ coordinator_pool::ID
pub async fn register_provider(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    provider_wallet: &Pubkey,
    crunch: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let (coordinator_pda, _) = shared_pda::coordinator_pda(&payer.pubkey());

    // Use payer wallet for PDA derivation: [EPOCH_CLAIM_RECORD_PROVIDER, payer.key(), provider_wallet]
    let (epoch_claim_record_pda, _) =
        pool_pda::epoch_claim_record_provider_pda(&payer.pubkey(), provider_wallet);

    let accounts = RegisterProvider {
        payer: payer.pubkey(),
        crunch: *crunch,
        coordinator: coordinator_pda,
        epoch_claim_record: epoch_claim_record_pda,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::RegisterProvider {
        address: *provider_wallet,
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

/// Derives PDAs for testing register_provider
///
/// Uses coordinator wallet for the epoch claim record derivation.
pub fn derive_register_provider_pdas(
    coordinator_wallet: &Pubkey,
    provider_wallet: &Pubkey,
) -> RegisterProviderTestSetup {
    let (coordinator_pda, _) = shared_pda::coordinator_pda(coordinator_wallet);

    // Uses coordinator_wallet for PDA derivation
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
    fn test_pda_derivation_consistency() {
        let coordinator_wallet = Pubkey::new_unique();
        let provider_wallet = Pubkey::new_unique();

        // Verify PDA derivation is deterministic
        let pdas1 = derive_register_provider_pdas(&coordinator_wallet, &provider_wallet);
        let pdas2 = derive_register_provider_pdas(&coordinator_wallet, &provider_wallet);

        assert_eq!(
            pdas1.epoch_claim_record_pda, pdas2.epoch_claim_record_pda,
            "PDA derivation should be deterministic"
        );
        assert_eq!(
            pdas1.coordinator_pda, pdas2.coordinator_pda,
            "Coordinator PDA should be deterministic"
        );
    }
}
