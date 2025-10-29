use {
    crate::errors::ErrorCode, crate::state::staking_positions::Target,
    crate::state::staking_positions_fixed_size::StakingPositions, anchor_lang::prelude::*,
};

/// Validates that a proposed set of positions meets all risk requirements
/// stake_account_positions is untrusted, while everything else is trusted
/// If it passes the risk check, it returns the max amount of balance
/// that can be withdrawn without violating risk constraints.
/// It's guaranteed that the returned value is between 0 and total_balance withdrawable
/// for now it only validates the coordinator pool exposure rule
pub fn validate(
    stake_account_positions: &StakingPositions,
    total_balance: u64,
    _current_epoch: u64,
) -> Result<u64> {
    let coordinator_pool_exposure: u64 =
        stake_account_positions.get_target_exposure(&Target::Coordinator)?;
    msg!("coordinator_pool_exposure: {}", coordinator_pool_exposure);
    msg!("total_balance: {}", total_balance);
    let withdrawable_balance = total_balance
        .checked_sub(coordinator_pool_exposure)
        .ok_or_else(|| error!(ErrorCode::TooMuchExposureToCoordinatorPool))?;

    Ok(withdrawable_balance)
}

#[cfg(test)]
pub mod tests {
    use {
        crate::{
            state::{
                staking_positions::TargetWithParameters,
                staking_positions_fixed_size::{StakingPosition, StakingPositions},
            },
            utils::risk::validate,
        },
        anchor_lang::prelude::Pubkey,
    };

    #[test]
    fn test_multiple_integrity_pool() {
        let current_epoch = 44;
        let positions = vec![
            StakingPosition {
                activation_epoch: 40,
                crnch_staked: 10,
                shares_acquired: 10,
                target_with_parameters: TargetWithParameters::CoordinatorPool {
                    coordinator: Pubkey::new_unique(),
                },
                unlocking_start: None,
            },
            StakingPosition {
                activation_epoch: 42,
                crnch_staked: 20,
                shares_acquired: 10,
                target_with_parameters: TargetWithParameters::CoordinatorPool {
                    coordinator: Pubkey::new_unique(),
                },
                unlocking_start: None,
            },
            StakingPosition {
                activation_epoch: 43,
                shares_acquired: 10,
                crnch_staked: 30,
                target_with_parameters: TargetWithParameters::CoordinatorPool {
                    coordinator: Pubkey::new_unique(),
                },
                unlocking_start: None,
            },
        ];
        let staking_positions = StakingPositions {
            stake_account_key: Pubkey::new_unique(),
            positions,
            total_crnch_staked: 60,
            bump: 0,
        };
        assert!(validate(&staking_positions, 50, current_epoch).is_err());
        // With balance of 125, all 60 staked should be locked (withdrawable = 0)
        assert_eq!(validate(&staking_positions, 125, current_epoch).unwrap(), 0);
        assert_eq!(
            validate(&staking_positions, 150, current_epoch).unwrap(),
            25
        );
    }
}
