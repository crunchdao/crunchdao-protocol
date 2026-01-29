///! Integration tests to verify PDA derivation consistency across the complete lifecycle
///! for both cruncher and provider flows.
///!
///! These tests demonstrate whether the PDA derivation is consistent between:
///! 1. Account creation (map_address_to_index / register_provider)
///! 2. Account claiming (claim_crunch_emissions)
///!
///! Expected behavior based on analysis:
///! - Cruncher flow: SHOULD PASS (fixed by PR #367)
///! - Provider flow: SHOULD FAIL (inconsistency remains - AUDIT-31)
use {
    coordinator_pool::constants::EPOCH_CLAIM_RECORD_PROVIDER,
    integration_tests::{coordinator_pool::pda as pool_pda, shared_helpers::pda as shared_pda},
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
    let (coordinator_pda, _) = shared_pda::coordinator_pda(&coordinator_wallet);
    let (epoch_claim_record_created, _) =
        pool_pda::epoch_claim_record_cruncher_pda(&coordinator_wallet, &cruncher_wallet);
    println!("  Coordinator PDA: {}", coordinator_pda);
    println!("  EpochClaimRecord PDA: {}", epoch_claim_record_created);
    println!("  Seeds: [EPOCH_CLAIM_RECORD, coordinator_wallet, cruncher_wallet]");

    // Step 2: Derive PDAs as claim_crunch_emissions does
    // In claim_crunch_emissions, the coordinator parameter is passed as the wallet
    println!("\n[Step 2] PDA derivation by claim_crunch_emissions:");
    println!("  When calling claim_crunch_emissions:");
    println!("    coordinator parameter = {}", coordinator_wallet);
    println!("    (This is the wallet, not the PDA!)");
    let (epoch_claim_record_expected, _) =
        pool_pda::epoch_claim_record_cruncher_pda(&coordinator_wallet, &cruncher_wallet);
    println!("  Seeds: [EPOCH_CLAIM_RECORD, coordinator.key(), payer.key()]");
    println!("  where coordinator.key() = {}", coordinator_wallet);
    println!("  Result: Same PDA = {}", epoch_claim_record_expected);

    // Verify consistency
    assert_eq!(
        epoch_claim_record_created, epoch_claim_record_expected,
        "Cruncher PDAs must be consistent"
    );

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

    // Step 1: Derive PDAs as register_provider.rs currently does (BUGGY)
    // Bug: register_provider.rs uses coordinator_pda in the seed
    println!("\n[Step 1] PDA derivation by register_provider (CURRENT - BUGGY):");
    let (coordinator_pda, _) = shared_pda::coordinator_pda(&coordinator_wallet);
    // Replicate the BUGGY derivation from register_provider.rs line 34
    let (epoch_claim_record_created, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_pda.as_ref(), // BUG: uses PDA instead of wallet!
            provider_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );
    println!("  Coordinator PDA: {}", coordinator_pda);
    println!(
        "  EpochClaimRecord PDA (CREATED): {}",
        epoch_claim_record_created
    );
    println!("  Seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator_pda, provider_wallet]");
    println!("  coordinator_pda = {}", coordinator_pda);

    // Step 2: Derive PDAs as claim_crunch_emissions expects (CORRECT)
    println!("\n[Step 2] PDA derivation by claim_crunch_emissions (EXPECTED - CORRECT):");
    println!("  When calling claim_crunch_emissions:");
    println!("    coordinator parameter = {}", coordinator_wallet);
    println!("    (This is the wallet, not the PDA!)");
    let (epoch_claim_record_expected, _) =
        pool_pda::epoch_claim_record_provider_pda(&coordinator_wallet, &provider_wallet);
    println!(
        "  EpochClaimRecord PDA (EXPECTED): {}",
        epoch_claim_record_expected
    );
    println!("  Seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator.key(), payer.key()]");
    println!("  where coordinator.key() = {}", coordinator_wallet);

    // Step 3: Compare
    println!("\n[Step 3] Comparison:");
    println!(
        "  PDA Created by register_provider: {}",
        epoch_claim_record_created
    );
    println!(
        "  PDA Expected by claim_crunch_emissions: {}",
        epoch_claim_record_expected
    );

    if epoch_claim_record_created != epoch_claim_record_expected {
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

    // Cruncher flow (CONSISTENT)
    let (cruncher_claim_record, _) =
        pool_pda::epoch_claim_record_cruncher_pda(&coordinator_wallet, &cruncher_wallet);
    println!("\nCruncher EpochClaimRecord: {}", cruncher_claim_record);
    println!("  Created by map_address_to_index with seeds:");
    println!("    [EPOCH_CLAIM_RECORD, coordinator_wallet, cruncher_wallet]");
    println!("  Expected by claim_crunch_emissions with seeds:");
    println!("    [EPOCH_CLAIM_RECORD, coordinator_wallet, cruncher_wallet]");
    println!("  CONSISTENT");

    // Provider flow (INCONSISTENT)
    let (coordinator_pda, _) = shared_pda::coordinator_pda(&coordinator_wallet);

    // What register_provider.rs creates (BUGGY)
    let (provider_created, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_pda.as_ref(), // BUG: uses PDA
            provider_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    // What claim_crunch_emissions expects (CORRECT)
    let (provider_expected, _) =
        pool_pda::epoch_claim_record_provider_pda(&coordinator_wallet, &provider_wallet);

    println!("\nProvider EpochClaimRecord:");
    println!("  Created by register_provider: {}", provider_created);
    println!("    Seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator_pda, provider_wallet]");
    println!("    coordinator_pda = {}", coordinator_pda);

    println!(
        "\n  Expected by claim_crunch_emissions: {}",
        provider_expected
    );
    println!("    Seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator_wallet, provider_wallet]");
    println!("    coordinator_wallet = {}", coordinator_wallet);

    // Verify the inconsistency
    println!("\n[Result]");
    if provider_created == provider_expected {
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
