use crate::{errors::ErrorCode, state::DynamicPositionArray};
use anchor_lang::prelude::*;

pub fn compute_voter_weight(
    stake_account_positions: &DynamicPositionArray,
    _total_supply: u64,
) -> Result<u64> {
    let mut raw_voter_weight: u64 = 0;
    for i in 0..stake_account_positions.get_position_capacity() {
        if let Some(position) = stake_account_positions.read_position(i)? {
            if position.is_voting() {
                raw_voter_weight = raw_voter_weight
                    .checked_add(position.amount)
                    .ok_or(ErrorCode::GenericOverflow)?;
            }
        }
    }

    let voter_weight: u64 = raw_voter_weight;
    Ok(voter_weight)
}
