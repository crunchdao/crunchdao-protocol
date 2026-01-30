/// Centralized PDA derivation functions for the Shared program.
///
/// This module provides a single source of truth for all PDA derivations
/// used in the shared program. All tests and instruction helpers
/// should use these functions instead of deriving PDAs inline.
use {
    shared::constants::{CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, COORDINATOR_SEED_CONSTANT},
    solana_sdk::pubkey::Pubkey,
};

/// Derives the Coordinator PDA for a given wallet (shared program version).
///
/// Seeds: `[COORDINATOR_SEED_CONSTANT, wallet]`
/// Program: shared::ID
///
/// # Note
/// This is different from the coordinator::ID Coordinator PDA.
/// The shared program has its own Coordinator PDA derivation.
pub fn coordinator_pda(wallet: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[COORDINATOR_SEED_CONSTANT.as_bytes(), wallet.as_ref()],
        &shared::ID,
    )
}

/// Derives the Cruncher PDA for a given wallet.
///
/// Seeds: `["cruncher", wallet]`
/// Program: shared::ID
pub fn cruncher_pda(wallet: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&["cruncher".as_bytes(), wallet.as_ref()], &shared::ID)
}

/// Derives the Checkpoint Claim Record PDA.
///
/// Seeds: `[CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, crunch, cruncher_pda]`
/// Program: coordinator::ID
///
/// # Important
/// Note that the third seed is the cruncher PDA (not the cruncher wallet).
/// You must first derive the cruncher PDA using `cruncher_pda()` and then
/// pass it to this function.
pub fn checkpoint_claim_record_pda(crunch: &Pubkey, cruncher_pda: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[
            CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT.as_bytes(),
            crunch.as_ref(),
            cruncher_pda.as_ref(),
        ],
        &coordinator::ID,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_coordinator_pda_consistency() {
        let wallet = Pubkey::new_unique();

        let (pda1, bump1) = coordinator_pda(&wallet);
        let (pda2, bump2) = coordinator_pda(&wallet);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
        assert_eq!(bump1, bump2, "Bump should be deterministic");
    }

    #[test]
    fn test_cruncher_pda_consistency() {
        let wallet = Pubkey::new_unique();

        let (pda1, bump1) = cruncher_pda(&wallet);
        let (pda2, bump2) = cruncher_pda(&wallet);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
        assert_eq!(bump1, bump2, "Bump should be deterministic");
    }

    #[test]
    fn test_checkpoint_claim_record_pda_consistency() {
        let crunch = Pubkey::new_unique();
        let cruncher_wallet = Pubkey::new_unique();

        // First derive the cruncher PDA
        let (cruncher_pda, _) = cruncher_pda(&cruncher_wallet);

        // Then derive the checkpoint claim record
        let (pda1, bump1) = checkpoint_claim_record_pda(&crunch, &cruncher_pda);
        let (pda2, bump2) = checkpoint_claim_record_pda(&crunch, &cruncher_pda);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
        assert_eq!(bump1, bump2, "Bump should be deterministic");
    }

    #[test]
    fn test_checkpoint_claim_record_requires_cruncher_pda() {
        let crunch = Pubkey::new_unique();
        let cruncher_wallet = Pubkey::new_unique();

        // Derive using cruncher PDA (correct)
        let (cruncher_pda, _) = cruncher_pda(&cruncher_wallet);
        let (pda_with_pda, _) = checkpoint_claim_record_pda(&crunch, &cruncher_pda);

        // Derive using cruncher wallet directly (incorrect)
        let (pda_with_wallet, _) = checkpoint_claim_record_pda(&crunch, &cruncher_wallet);

        assert_ne!(
            pda_with_pda, pda_with_wallet,
            "Using wallet vs PDA should produce different results"
        );
    }

    #[test]
    fn test_coordinator_and_cruncher_pdas_are_different() {
        let wallet = Pubkey::new_unique();

        let (coordinator, _) = coordinator_pda(&wallet);
        let (cruncher, _) = cruncher_pda(&wallet);

        assert_ne!(
            coordinator, cruncher,
            "Coordinator and cruncher PDAs should be different for the same wallet"
        );
    }
}
