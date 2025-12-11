use anchor_lang::prelude::*;
use {crate::errors::ErrorCode, crate::state::DynamicPositionArray};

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
    let total_exposure: u64 = stake_account_positions.get_total_exposure(current_epoch)?;
    let withdrawable_balance = total_balance
        .checked_sub(total_exposure)
        .ok_or_else(|| error!(ErrorCode::TooMuchExposure))?;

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
        let mut fixture = DynamicPositionArrayAccount::default();
        let mut pd = fixture.to_dynamic_position_array();

        let _ = pd.write_position(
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

        let _ = pd.write_position(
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

        let _ = pd.write_position(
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

        let _ = pd.write_position(
            3,
            &Position {
                activation_epoch: 40,
                amount: 30,
                target_with_parameters: TargetWithParameters::CoordinatorPool {
                    coordinator: Pubkey::new_unique(),
                },
                unlocking_start: Some(41),
            },
        );

        let staking_positions = &pd;
        assert!(validate(&staking_positions, 80, 40).is_err()); // unlocking position does count
        assert!(validate(&staking_positions, 80, 41).is_err()); // unlocking position does count

        // With balance of 60, all 60 staked should be locked (withdrawable = 0)
        assert_eq!(validate(&staking_positions, 80, 42).unwrap(), 20); // unlocked position does not count
        assert_eq!(validate(&staking_positions, 60, 43).unwrap(), 0);
        assert_eq!(validate(&staking_positions, 150, 43).unwrap(), 90);
    }
}
