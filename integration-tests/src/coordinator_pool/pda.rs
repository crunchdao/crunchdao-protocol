/// Centralized PDA derivation functions for the Coordinator Pool program.
///
/// This module provides a single source of truth for all PDA derivations
/// used in the coordinator_pool program. All tests and instruction helpers
/// should use these functions instead of deriving PDAs inline.
use {
    coordinator_pool::constants::{
        ADDRESS_INDEX_MAP_ITEM_SEED, COORDINATOR_POOL_CONFIG, DELEGATION_RECORD,
        EPOCH_CLAIM_RECORD, EPOCH_CLAIM_RECORD_PROVIDER, SEASONS_SEED, SLASH_EVENT_SEED,
    },
    solana_sdk::pubkey::Pubkey,
};

/// Derives the Pool Config PDA.
///
/// Seeds: `[COORDINATOR_POOL_CONFIG]`
/// Program: coordinator_pool::ID
pub fn pool_config_pda() -> Pubkey {
    Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID).0
}

/// Derives the Seasons PDA.
///
/// Seeds: `[SEASONS_SEED]`
/// Program: coordinator_pool::ID
pub fn seasons_pda() -> Pubkey {
    Pubkey::find_program_address(&[SEASONS_SEED.as_bytes()], &coordinator_pool::ID).0
}

/// Derives the Epoch Claim Record PDA for a cruncher.
///
/// Seeds: `[EPOCH_CLAIM_RECORD, coordinator_wallet, cruncher_wallet]`
/// Program: coordinator_pool::ID
///
/// # Important
/// This uses the coordinator WALLET (not PDA) as the second seed.
/// This was fixed in PR #367 for the cruncher flow.
pub fn epoch_claim_record_cruncher_pda(
    coordinator_wallet: &Pubkey,
    cruncher_wallet: &Pubkey,
) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD.as_bytes(),
            coordinator_wallet.as_ref(),
            cruncher_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    )
}

/// Derives the Epoch Claim Record PDA for a provider.
///
/// Seeds: `[EPOCH_CLAIM_RECORD_PROVIDER, coordinator_wallet, provider_wallet]`
/// Program: coordinator_pool::ID
///
/// # Important
/// This should use the coordinator WALLET (not PDA) as the second seed to match
/// how claim_crunch_emissions derives the PDA.
///
/// # Bug Note (AUDIT-31)
/// Previously, register_provider.rs used coordinator_pda instead of coordinator_wallet,
/// causing a PDA mismatch. This was fixed in PR #367; this helper matches the corrected
/// derivation (coordinator_wallet).
pub fn epoch_claim_record_provider_pda(
    coordinator_wallet: &Pubkey,
    provider_wallet: &Pubkey,
) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_wallet.as_ref(),
            provider_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    )
}

/// Derives the Address Index Map Item PDA.
///
/// Seeds: `[ADDRESS_INDEX_MAP_ITEM_SEED, wallet]`
/// Program: coordinator_pool::ID
pub fn address_index_map_item_pda(wallet: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[ADDRESS_INDEX_MAP_ITEM_SEED.as_bytes(), wallet.as_ref()],
        &coordinator_pool::ID,
    )
}

/// Derives the Delegation Record PDA.
///
/// Seeds: `[DELEGATION_RECORD, coordinator, delegator]`
/// Program: coordinator_pool::ID
pub fn delegation_record_pda(coordinator: &Pubkey, delegator: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[
            DELEGATION_RECORD.as_bytes(),
            coordinator.as_ref(),
            delegator.as_ref(),
        ],
        &coordinator_pool::ID,
    )
}

/// Derives the Slash Event PDA.
///
/// Seeds: `[SLASH_EVENT_SEED, coordinator, index_bytes]`
/// Program: coordinator_pool::ID
pub fn slash_event_pda(coordinator: &Pubkey, index: u64) -> (Pubkey, u8) {
    Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            coordinator.as_ref(),
            index.to_be_bytes().as_ref(),
        ],
        &coordinator_pool::ID,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_epoch_claim_record_cruncher_pda_consistency() {
        let coordinator_wallet = Pubkey::new_unique();
        let cruncher_wallet = Pubkey::new_unique();

        let (pda1, bump1) = epoch_claim_record_cruncher_pda(&coordinator_wallet, &cruncher_wallet);
        let (pda2, bump2) = epoch_claim_record_cruncher_pda(&coordinator_wallet, &cruncher_wallet);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
        assert_eq!(bump1, bump2, "Bump should be deterministic");
    }

    #[test]
    fn test_epoch_claim_record_provider_pda_consistency() {
        let coordinator_wallet = Pubkey::new_unique();
        let provider_wallet = Pubkey::new_unique();

        let (pda1, bump1) = epoch_claim_record_provider_pda(&coordinator_wallet, &provider_wallet);
        let (pda2, bump2) = epoch_claim_record_provider_pda(&coordinator_wallet, &provider_wallet);

        assert_eq!(pda1, pda2, "PDA derivation should be deterministic");
        assert_eq!(bump1, bump2, "Bump should be deterministic");
    }

    #[test]
    fn test_pool_config_pda_is_constant() {
        let pda1 = pool_config_pda();
        let pda2 = pool_config_pda();

        assert_eq!(pda1, pda2, "Pool config PDA should always be the same");
    }

    #[test]
    fn test_seasons_pda_is_constant() {
        let pda1 = seasons_pda();
        let pda2 = seasons_pda();

        assert_eq!(pda1, pda2, "Seasons PDA should always be the same");
    }
}
