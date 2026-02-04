/// Centralized PDA derivation functions for the Coordinator program.
///
/// This module provides a single source of truth for all PDA derivations
/// used in the coordinator program. All tests and instruction helpers
/// should use these functions instead of deriving PDAs inline.
use anchor_lang::prelude::Pubkey;
use coordinator::constants::{
    CONFIG_SEED, COORDINATOR_SEED, CRUNCH_AUTHORITY_SEED, CRUNCH_SEED, CRUNCH_VAULT_SEED,
    SMP_HOTKEY,
};

/// Derives the Config PDA.
///
/// Seeds: `[CONFIG_SEED]`
/// Program: coordinator::ID
pub fn config_pda() -> Pubkey {
    Pubkey::find_program_address(&[CONFIG_SEED.as_bytes()], &coordinator::ID).0
}

/// Derives the Coordinator PDA for a given owner wallet.
///
/// Seeds: `[COORDINATOR_SEED, owner]`
/// Program: coordinator::ID
pub fn coordinator_pda(owner: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[COORDINATOR_SEED.as_bytes(), owner.as_ref()],
        &coordinator::ID,
    )
    .0
}

/// Derives the Crunch PDA for a given name.
///
/// Seeds: `[CRUNCH_SEED, name]`
/// Program: coordinator::ID
pub fn crunch_pda(name: &str) -> Pubkey {
    Pubkey::find_program_address(&[CRUNCH_SEED.as_bytes(), name.as_bytes()], &coordinator::ID).0
}

/// Derives the Reward Vault PDA for a given crunch.
///
/// Seeds: `[CRUNCH_VAULT_SEED, crunch]`
/// Program: coordinator::ID
pub fn reward_vault_pda(crunch: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[CRUNCH_VAULT_SEED.as_bytes(), crunch.as_ref()],
        &coordinator::ID,
    )
}

/// Derives the Reward Vault Authority PDA for a given crunch.
///
/// Seeds: `[CRUNCH_AUTHORITY_SEED, crunch]`
/// Program: coordinator::ID
pub fn reward_vault_authority_pda(crunch: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.as_ref()],
        &coordinator::ID,
    )
}

/// Derives the SMP Hotkey PDA for a given owner.
///
/// Seeds: `[SMP_HOTKEY, owner]`
/// Program: coordinator::ID
pub fn smp_hotkey_pda(owner: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[SMP_HOTKEY.as_bytes(), owner.as_ref()], &coordinator::ID)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_config_pda_is_constant() {
        let pda1 = config_pda();
        let pda2 = config_pda();

        assert_eq!(pda1, pda2, "Config PDA should always be the same");
    }

    #[test]
    fn test_coordinator_pda_consistency() {
        let owner = Pubkey::new_unique();

        let pda1 = coordinator_pda(&owner);
        let pda2 = coordinator_pda(&owner);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
    }

    #[test]
    fn test_crunch_pda_consistency() {
        let name = "test_crunch";

        let pda1 = crunch_pda(name);
        let pda2 = crunch_pda(name);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
    }

    #[test]
    fn test_different_crunch_names_produce_different_pdas() {
        let pda1 = crunch_pda("crunch1");
        let pda2 = crunch_pda("crunch2");

        assert_ne!(pda1, pda2, "Different names should produce different PDAs");
    }

    #[test]
    fn test_reward_vault_pda_consistency() {
        let crunch = Pubkey::new_unique();

        let (pda1, bump1) = reward_vault_pda(&crunch);
        let (pda2, bump2) = reward_vault_pda(&crunch);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
        assert_eq!(bump1, bump2, "Bump should be deterministic");
    }

    #[test]
    fn test_reward_vault_and_authority_are_different() {
        let crunch = Pubkey::new_unique();

        let (vault, _) = reward_vault_pda(&crunch);
        let (authority, _) = reward_vault_authority_pda(&crunch);

        assert_ne!(
            vault, authority,
            "Vault and authority PDAs should be different"
        );
    }
}
