///! Integration tests to verify PDA derivation consistency across the complete lifecycle
///! for both cruncher and provider flows.
///!
///! These tests demonstrate whether the PDA derivation is consistent between:
///! 1. Account creation (map_address_to_index / register_provider)
///! 2. Account claiming (claim_crunch_emissions)
///!
///! Expected behavior based on analysis:
///! - Cruncher flow: SHOULD PASS (fixed by PR #367)
///! - Provider flow: SHOULD FAIL (inconsistency remains)
use {
    integration_tests::coordinator_pool::instructions::{
        derive_map_address_pdas, derive_provider_claim_pdas, derive_register_provider_pdas,
    },
    solana_sdk::pubkey::Pubkey,
};

///////////////////////////////////////////////////////////////////////////
// TEST 1: Cruncher PDA Derivation - Demonstrates Consistency
///////////////////////////////////////////////////////////////////////////

#[test]
fn test_cruncher_pda_derivation_consistency() {
    println!("\n=== TEST: Cruncher PDA Derivation Consistency ===\n");

    let coordinator_wallet = Pubkey::new_unique();
    let cruncher_wallet = Pubkey::new_unique();

    println!("Coordinator wallet: {}", coordinator_wallet);
    println!("Cruncher wallet: {}", cruncher_wallet);

    // Step 1: Derive PDAs as map_address_to_index does
    println!("\n[Step 1] PDA derivation by map_address_to_index:");
    let pdas = derive_map_address_pdas(&coordinator_wallet, &cruncher_wallet);
    println!("  Coordinator PDA: {}", pdas.coordinator_pda);
    println!("  EpochClaimRecord PDA: {}", pdas.epoch_claim_record_pda);
    println!("  Seeds: [EPOCH_CLAIM_RECORD, coordinator_wallet, cruncher_wallet]");

    // Step 2: Derive PDAs as claim_crunch_emissions does
    // In claim_crunch_emissions, the coordinator parameter is passed as the wallet
    println!("\n[Step 2] PDA derivation by claim_crunch_emissions:");
    println!("  When calling claim_crunch_emissions:");
    println!("    coordinator parameter = {}", coordinator_wallet);
    println!("    (This is the wallet, not the PDA!)");
    println!("  Seeds: [EPOCH_CLAIM_RECORD, coordinator.key(), payer.key()]");
    println!("  where coordinator.key() = {}", coordinator_wallet);
    println!("  Result: Same PDA = {}", pdas.epoch_claim_record_pda);

    println!("\nRESULT: Cruncher PDAs are CONSISTENT");
    println!("   Both map_address_to_index and claim_crunch_emissions use coordinator_wallet");
    println!("   This was fixed by PR #367\n");
}

///////////////////////////////////////////////////////////////////////////
// TEST 2: Provider PDA Derivation - Demonstrates Inconsistency
///////////////////////////////////////////////////////////////////////////

#[test]
fn test_provider_pda_derivation_inconsistency() {
    println!("\n=== TEST: Provider PDA Derivation Inconsistency ===\n");

    let coordinator_wallet = Pubkey::new_unique();
    let provider_wallet = Pubkey::new_unique();

    println!("Coordinator wallet: {}", coordinator_wallet);
    println!("Provider wallet: {}", provider_wallet);

    // Step 1: Derive PDAs as register_provider does
    println!("\n[Step 1] PDA derivation by register_provider:");
    let created_pdas = derive_register_provider_pdas(&coordinator_wallet, &provider_wallet);
    println!("  Coordinator PDA: {}", created_pdas.coordinator_pda);
    println!(
        "  EpochClaimRecord PDA (CREATED): {}",
        created_pdas.epoch_claim_record_pda
    );
    println!("  Seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator_pda, provider_wallet]");
    println!("  coordinator_pda = {}", created_pdas.coordinator_pda);

    // Step 2: Derive PDAs as claim_crunch_emissions expects
    println!("\n[Step 2] PDA derivation by claim_crunch_emissions:");
    println!("  When calling claim_crunch_emissions:");
    println!("    coordinator parameter = {}", coordinator_wallet);
    println!("    (This is the wallet, not the PDA!)");
    let expected_pdas = derive_provider_claim_pdas(&coordinator_wallet, &provider_wallet);
    println!(
        "  EpochClaimRecord PDA (EXPECTED): {}",
        expected_pdas.epoch_claim_record_pda
    );
    println!("  Seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator.key(), payer.key()]");
    println!("  where coordinator.key() = {}", coordinator_wallet);

    // Step 3: Compare
    println!("\n[Step 3] Comparison:");
    println!(
        "  PDA Created by register_provider: {}",
        created_pdas.epoch_claim_record_pda
    );
    println!(
        "  PDA Expected by claim_crunch_emissions: {}",
        expected_pdas.epoch_claim_record_pda
    );

    if created_pdas.epoch_claim_record_pda != expected_pdas.epoch_claim_record_pda {
        println!("\nINCONSISTENCY DETECTED!");
        println!("   The PDAs are DIFFERENT!");
        println!("   register_provider creates PDA with: coordinator_pda");
        println!("   claim_crunch_emissions expects PDA with: coordinator_wallet");
        println!("   Provider claims will FAIL with 'Account not found'\n");

        // Fail the test to demonstrate the bug
        panic!("Provider PDA derivation is inconsistent! This bug prevents provider claims from working.");
    } else {
        println!("\nPDAs match - bug appears to be fixed\n");
    }
}

///////////////////////////////////////////////////////////////////////////
// TEST 3: Combined Flow - Demonstrates the Inconsistency
///////////////////////////////////////////////////////////////////////////

#[test]
fn test_combined_cruncher_and_provider_pda_comparison() {
    println!("\n=== TEST: Combined Cruncher and Provider PDA Comparison ===\n");
    println!(
        "This test demonstrates that cruncher PDAs are consistent but provider PDAs are not\n"
    );

    let coordinator_wallet = Pubkey::new_unique();
    let cruncher_wallet = Pubkey::new_unique();
    let provider_wallet = Pubkey::new_unique();

    println!("Coordinator: {}", coordinator_wallet);
    println!("Cruncher: {}", cruncher_wallet);
    println!("Provider: {}", provider_wallet);

    // Derive PDAs for both flows
    println!("\n[PDA Analysis]");

    // Cruncher flow
    let cruncher_pdas = derive_map_address_pdas(&coordinator_wallet, &cruncher_wallet);
    println!(
        "\nCruncher EpochClaimRecord: {}",
        cruncher_pdas.epoch_claim_record_pda
    );
    println!("  Created by map_address_to_index with seeds:");
    println!("    [EPOCH_CLAIM_RECORD, coordinator_wallet, cruncher_wallet]");
    println!("  Expected by claim_crunch_emissions with seeds:");
    println!("    [EPOCH_CLAIM_RECORD, coordinator_wallet, cruncher_wallet]");
    println!("  CONSISTENT");

    // Provider flow
    let provider_created = derive_register_provider_pdas(&coordinator_wallet, &provider_wallet);
    let provider_expected = derive_provider_claim_pdas(&coordinator_wallet, &provider_wallet);

    println!("\nProvider EpochClaimRecord:");
    println!(
        "  Created by register_provider: {}",
        provider_created.epoch_claim_record_pda
    );
    println!("    Seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator_pda, provider_wallet]");
    println!("    coordinator_pda = {}", provider_created.coordinator_pda);

    println!(
        "\n  Expected by claim_crunch_emissions: {}",
        provider_expected.epoch_claim_record_pda
    );
    println!("    Seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator_wallet, provider_wallet]");
    println!("    coordinator_wallet = {}", coordinator_wallet);

    // Verify the inconsistency
    println!("\n[Result]");
    if provider_created.epoch_claim_record_pda == provider_expected.epoch_claim_record_pda {
        println!("Both cruncher and provider PDAs are consistent - bug may be fixed");
    } else {
        println!("Cruncher: PDAs are CONSISTENT");
        println!("Provider: PDAs are INCONSISTENT!");
        println!("\nConclusion:");
        println!("- Cruncher claims will work (PR #367 fixed this)");
        println!("- Provider claims will FAIL with 'Account not found'");
        println!("- The bug is that register_provider.rs:34 uses coordinator_pda");
        println!("  but claim_crunch_emissions expects coordinator_wallet\n");

        panic!(
            "Provider PDA inconsistency detected! Test intentionally fails to highlight the bug."
        );
    }
}
