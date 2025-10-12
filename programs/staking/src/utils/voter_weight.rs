use crate::errors::ErrorCode;
use crate::state::{StakingPosition, TargetWithParameters};

pub fn compute_voter_weight(
    staking_positions: &Vec<StakingPosition>,
    _total_supply: u64,
) -> Result<u64, ErrorCode> {
    let raw_voter_weight: u64 = staking_positions
        .iter()
        .filter(|p| p.target_with_parameters == TargetWithParameters::Governance)
        .map(|p| p.crnch_staked)
        .sum();

    let voter_weight: u64 = raw_voter_weight;
    Ok(voter_weight)
}
