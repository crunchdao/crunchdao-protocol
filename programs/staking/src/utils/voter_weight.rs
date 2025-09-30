use crate::errors::ErrorCode;
use crate::state::{StakeTarget, StakingPosition};

pub fn compute_voter_weight(
    staking_positions: &Vec<StakingPosition>,
    total_supply: u64,
) -> Result<u64, ErrorCode> {
    let raw_voter_weight: u64 = staking_positions
        .iter()
        .filter(|p| p.target == StakeTarget::Governance)
        .map(|p| p.crnch_staked)
        .sum();

    let voter_weight: u64 = ((u128::from(raw_voter_weight)) * (u128::from(total_supply)))
        .checked_div(u128::from(total_supply))
        .unwrap_or(0_u128)
        .try_into()
        .map_err(|_| ErrorCode::GenericOverflow)?;
    Ok(voter_weight)
}
