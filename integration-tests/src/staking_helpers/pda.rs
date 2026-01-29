/// Centralized PDA derivation functions for the Staking program.
///
/// This module provides a single source of truth for all PDA derivations
/// used in the staking program. All tests and instruction helpers
/// should use these functions instead of deriving PDAs inline.
use {
    solana_sdk::pubkey::Pubkey,
    staking::constants::{
        DEPOSIT_AUTHORITY_SEED, DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED,
        TARGET_SEED, VOTING_TARGET_SEED,
    },
};

/// Derives the Staking Config PDA.
///
/// Seeds: `[STAKING_CONFIG_SEED]`
/// Program: staking::ID
pub fn staking_config_pda() -> Pubkey {
    Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0
}

/// Derives the Staking Account PDA for a given owner.
///
/// Seeds: `[STAKING_ACCOUNT_SEED, owner]`
/// Program: staking::ID
pub fn staking_account_pda(owner: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), owner.as_ref()],
        &staking::ID,
    )
}

/// Derives the Deposit PDA for a given owner.
///
/// Seeds: `[DEPOSIT_SEED, owner]`
/// Program: staking::ID
pub fn deposit_pda(owner: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[DEPOSIT_SEED.as_bytes(), owner.as_ref()], &staking::ID)
}

/// Derives the Deposit Authority PDA for a given stake account.
///
/// Seeds: `[DEPOSIT_AUTHORITY_SEED, stake_account]`
/// Program: staking::ID
pub fn deposit_authority_pda(stake_account: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[DEPOSIT_AUTHORITY_SEED.as_bytes(), stake_account.as_ref()],
        &staking::ID,
    )
}

/// Derives the Voting Target Metadata PDA.
///
/// Seeds: `[TARGET_SEED, VOTING_TARGET_SEED]`
/// Program: staking::ID
pub fn voting_target_metadata_pda() -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[TARGET_SEED.as_bytes(), VOTING_TARGET_SEED.as_bytes()],
        &staking::ID,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_staking_config_pda_is_constant() {
        let pda1 = staking_config_pda();
        let pda2 = staking_config_pda();

        assert_eq!(pda1, pda2, "Staking config PDA should always be the same");
    }

    #[test]
    fn test_staking_account_pda_consistency() {
        let owner = Pubkey::new_unique();

        let (pda1, bump1) = staking_account_pda(&owner);
        let (pda2, bump2) = staking_account_pda(&owner);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
        assert_eq!(bump1, bump2, "Bump should be deterministic");
    }

    #[test]
    fn test_deposit_pda_consistency() {
        let owner = Pubkey::new_unique();

        let (pda1, bump1) = deposit_pda(&owner);
        let (pda2, bump2) = deposit_pda(&owner);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
        assert_eq!(bump1, bump2, "Bump should be deterministic");
    }

    #[test]
    fn test_deposit_authority_pda_consistency() {
        let stake_account = Pubkey::new_unique();

        let (pda1, bump1) = deposit_authority_pda(&stake_account);
        let (pda2, bump2) = deposit_authority_pda(&stake_account);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
        assert_eq!(bump1, bump2, "Bump should be deterministic");
    }

    #[test]
    fn test_voting_target_metadata_pda_is_constant() {
        let (pda1, bump1) = voting_target_metadata_pda();
        let (pda2, bump2) = voting_target_metadata_pda();

        assert_eq!(
            pda1, pda2,
            "Voting target metadata PDA should always be the same"
        );
        assert_eq!(bump1, bump2, "Bump should be the same");
    }

    #[test]
    fn test_deposit_and_staking_account_are_different() {
        let owner = Pubkey::new_unique();

        let (deposit, _) = deposit_pda(&owner);
        let (staking_account, _) = staking_account_pda(&owner);

        assert_ne!(
            deposit, staking_account,
            "Deposit and staking account PDAs should be different"
        );
    }
}
