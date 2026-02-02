//! Test helpers for creating CoordinatorPoolData accounts
//!
//! This module provides utilities to create CoordinatorPoolData accounts for testing
//! with configurable coordinators, stake amounts, and active/inactive states.
//!
//! # Examples
//!
//! ## Create pool data with a single active coordinator
//! ```ignore
//! use integration_tests::coordinator_pool::helpers::*;
//!
//! let pool_data_keypair = create_coordinator_pool_data_with_active_coordinator(
//!     &mut program_test,
//!     &rent,
//!     coordinator_pubkey,
//! );
//! ```
//!
//! ## Create pool data with multiple coordinators
//! ```ignore
//! let coordinators = vec![
//!     CoordinatorEntry::active(coordinator1_pubkey),
//!     CoordinatorEntry::inactive(coordinator2_pubkey),
//!     CoordinatorEntry::new(coordinator3_pubkey, 500_000, 250_000),
//! ];
//!
//! let pool_data_keypair = create_coordinator_pool_data_account(
//!     &mut program_test,
//!     &rent,
//!     &coordinators,
//! );
//! ```

use {
    coordinator_pool::{
        constants::MAX_COORDINATORS,
        state::coordinator_pool::{CoordinatorPoolData, DelegationState},
    },
    solana_program_test::ProgramTest,
    solana_sdk::{
        account::Account,
        pubkey::Pubkey,
        rent::Rent,
        signature::{Keypair, Signer},
    },
    std::mem::size_of,
};

#[derive(Debug, Clone)]
pub struct CoordinatorEntry {
    pub pubkey: Pubkey,
    pub delegated_stake: u64,
    pub self_stake: u64,
}

impl CoordinatorEntry {
    pub fn new(pubkey: Pubkey, delegated_stake: u64, self_stake: u64) -> Self {
        Self {
            pubkey,
            delegated_stake,
            self_stake,
        }
    }

    pub fn active(pubkey: Pubkey) -> Self {
        Self {
            pubkey,
            delegated_stake: 1_000_000,
            self_stake: 1_000_000,
        }
    }

    pub fn inactive(pubkey: Pubkey) -> Self {
        Self {
            pubkey,
            delegated_stake: 0,
            self_stake: 0,
        }
    }
}

/// Creates a CoordinatorPoolData account for testing with configurable coordinators
///
/// # Arguments
/// * `program_test` - The ProgramTest instance to add the account to
/// * `rent` - Rent sysvar for calculating minimum balance
/// * `coordinators` - List of coordinators to register (max MAX_COORDINATORS)
///
/// # Returns
/// The keypair for the created CoordinatorPoolData account
///
/// # Example
/// ```ignore
/// let coordinator_pubkey = payer.pubkey();
/// let pool_data_keypair = create_coordinator_pool_data_account(
///     &mut program_test,
///     &rent,
///     &[CoordinatorEntry::active(coordinator_pubkey)],
/// );
/// ```
pub fn create_coordinator_pool_data_account(
    program_test: &mut ProgramTest,
    rent: &Rent,
    coordinators: &[CoordinatorEntry],
) -> Keypair {
    assert!(
        coordinators.len() <= MAX_COORDINATORS,
        "Cannot register more than {} coordinators",
        MAX_COORDINATORS
    );

    let coordinator_pool_data_keypair = Keypair::new();
    let pool_data_size = 8 + size_of::<CoordinatorPoolData>();
    let mut pool_data_bytes = vec![0u8; pool_data_size];

    // Write discriminator
    let pool_data_discriminator = solana_sdk::hash::hashv(&[b"account:CoordinatorPoolData"]);
    pool_data_bytes[..8].copy_from_slice(&pool_data_discriminator.to_bytes()[..8]);

    // SAFETY: We've allocated the correct size for CoordinatorPoolData and the struct
    // implements Pod + Zeroable, so casting from zero-initialized bytes is safe.
    // The struct uses #[repr(C)] so the layout is well-defined and stable.
    let pool_data: &mut CoordinatorPoolData =
        bytemuck::from_bytes_mut(&mut pool_data_bytes[8..pool_data_size]);

    // Populate with coordinator data using the typed struct interface
    for (i, coordinator) in coordinators.iter().enumerate() {
        pool_data.coordinators[i] = coordinator.pubkey;
        pool_data.del_state[i] = DelegationState {
            total_delegation: coordinator.delegated_stake,
            delta_delegation: 0,
        };
        pool_data.self_del_state[i] = DelegationState {
            total_delegation: coordinator.self_stake,
            delta_delegation: 0,
        };
    }

    // The modifications to pool_data are already reflected in pool_data_bytes
    // because pool_data is a mutable reference to that memory

    program_test.add_account(
        coordinator_pool_data_keypair.pubkey(),
        Account {
            lamports: rent.minimum_balance(pool_data_size),
            data: pool_data_bytes,
            owner: coordinator_pool::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    coordinator_pool_data_keypair
}

/// Creates a CoordinatorPoolData account with a single active coordinator
///
/// Convenience wrapper for the common case of testing with one active coordinator.
pub fn create_coordinator_pool_data_with_active_coordinator(
    program_test: &mut ProgramTest,
    rent: &Rent,
    coordinator_pubkey: Pubkey,
) -> Keypair {
    create_coordinator_pool_data_account(
        program_test,
        rent,
        &[CoordinatorEntry::active(coordinator_pubkey)],
    )
}

/// Creates a CoordinatorPoolData account with multiple coordinators
///
/// Convenience wrapper for testing with multiple coordinators.
pub fn create_coordinator_pool_data_with_coordinators(
    program_test: &mut ProgramTest,
    rent: &Rent,
    coordinator_pubkeys: &[Pubkey],
    all_active: bool,
) -> Keypair {
    let coordinators: Vec<CoordinatorEntry> = coordinator_pubkeys
        .iter()
        .map(|pubkey| {
            if all_active {
                CoordinatorEntry::active(*pubkey)
            } else {
                CoordinatorEntry::inactive(*pubkey)
            }
        })
        .collect();

    create_coordinator_pool_data_account(program_test, rent, &coordinators)
}
