use crate::{errors::CoordinatorPoolError, utils::types::FRAC_64_MULTIPLIER_U128};
use anchor_lang::prelude::*;
use shared::constants::COORDINATOR_SEED_CONSTANT;
use shared::coordinator::{Coordinator, CoordinatorState};
use shared::crunch::CrunchState;
use shared::CRUNCH_DISCRIMINATOR;

const CRUNCH_STATE_OFFSET: usize = 8 + 32 + 1 + 1 + 32 + 1;

#[inline]
pub fn ratio_scaled(numer: u64, denom: u64) -> Result<u64> {
    if denom == 0 {
        return Ok(0);
    }
    // (numer * SCALE) / denom, all in u128 to avoid overflow
    let n = (numer as u128)
        .checked_mul(FRAC_64_MULTIPLIER_U128)
        .ok_or(CoordinatorPoolError::GenericOverflow)?;
    let result = n / (denom as u128);

    u64::try_from(result).map_err(|_| CoordinatorPoolError::GenericOverflow.into())
}

pub fn require_valid_coordinator(coordinator: &Coordinator) -> Result<()> {
    require!(
        coordinator.state == CoordinatorState::Approved,
        CoordinatorPoolError::InvalidCoordinator
    );
    Ok(())
}

pub fn require_crunch_from_coordinator(
    crunch: &AccountInfo,
    coordinator_wallet: &Pubkey,
) -> Result<()> {
    require!(
        crunch.owner == &shared::ID,
        CoordinatorPoolError::InvalidCrunch
    );

    let crunch_data = crunch.try_borrow_data()?;

    require!(
        &crunch_data[0..8] == CRUNCH_DISCRIMINATOR,
        CoordinatorPoolError::InvalidCrunch
    );

    require!(
        crunch_data.len() >= 40, // At least 8 bytes discriminator + 32 bytes Pubkey
        CoordinatorPoolError::InvalidCrunch
    );
    require!(
        crunch_data.len() > CRUNCH_STATE_OFFSET,
        CoordinatorPoolError::InvalidCrunch
    );

    // Read exactly 32 bytes for the coordinator pubkey (first field after discriminator)
    let coordinator_bytes = &crunch_data[8..40];
    let crunch_coordinator_pda =
        Pubkey::try_from(coordinator_bytes).map_err(|_| CoordinatorPoolError::InvalidCrunch)?;

    // Derive the coordinator PDA from the wallet to compare with the crunch's coordinator field
    let (expected_coordinator_pda, _) = Pubkey::find_program_address(
        &[
            COORDINATOR_SEED_CONSTANT.as_bytes(),
            coordinator_wallet.as_ref(),
        ],
        &shared::ID,
    );

    require!(
        crunch_coordinator_pda == expected_coordinator_pda,
        CoordinatorPoolError::InvalidCoordinatorForCrunch
    );

    let crunch_state = crunch_data[CRUNCH_STATE_OFFSET];
    require!(
        CrunchState::try_from(crunch_state).ok() == Some(CrunchState::Started),
        CoordinatorPoolError::InvalidCrunchState
    );

    Ok(())
}
