use anchor_lang::prelude::*;
use {
    crate::errors::ErrorCode, crate::state::staking_positions::Target,
    crate::state::DynamicPositionArray,
};

/// Validates that a proposed set of positions meets all risk requirements
/// stake_account_positions is untrusted, while everything else is trusted
/// If it passes the risk check, it returns the max amount of balance
/// that can be withdrawn without violating risk constraints.
/// It's guaranteed that the returned value is between 0 and total_balance withdrawable
/// for now it only validates the coordinator pool exposure rule
pub fn validate(
    stake_account_positions: &DynamicPositionArray,
    total_balance: u64,
    current_epoch: u64,
) -> Result<u64> {
    let coordinator_pool_exposure: u64 =
        stake_account_positions.get_target_exposure(&Target::Coordinator, current_epoch)?;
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
            state::{DynamicPositionArrayAccount, Position, TargetWithParameters},
            utils::risk::validate,
        },
        anchor_lang::prelude::Pubkey,
    };

    #[test]
    fn test_multiple_coordinator_pool() {
        let current_epoch = 44;

        let mut fixture = DynamicPositionArrayAccount::default();
        let mut pd = fixture.to_dynamic_position_array();

        pd.write_position(
            0,
            &Position {
                activation_epoch: 40,
                amount: 10,
                target_with_parameters: TargetWithParameters::CoordinatorPool {
                    coordinator: Pubkey::new_unique(),
                },
                unlocking_start: None,
            },
        );

        pd.write_position(
            1,
            &Position {
                activation_epoch: 42,
                amount: 20,
                target_with_parameters: TargetWithParameters::CoordinatorPool {
                    coordinator: Pubkey::new_unique(),
                },
                unlocking_start: None,
            },
        );

        pd.write_position(
            2,
            &Position {
                activation_epoch: 43,
                amount: 30,
                target_with_parameters: TargetWithParameters::CoordinatorPool {
                    coordinator: Pubkey::new_unique(),
                },
                unlocking_start: None,
            },
        );

        let staking_positions = &pd;
        assert!(validate(&staking_positions, 50, current_epoch).is_err());
        // With balance of 60, all 60 staked should be locked (withdrawable = 0)
        assert_eq!(validate(&staking_positions, 60, current_epoch).unwrap(), 0);
        assert_eq!(
            validate(&staking_positions, 150, current_epoch).unwrap(),
            90
        );
    }
}
