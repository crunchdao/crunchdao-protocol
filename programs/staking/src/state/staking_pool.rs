use crate::constants::*;
use crate::errors::ErrorCode;
use crate::sqrt_bonding_curve::SqrtBondingCurve;
use anchor_lang::prelude::*;
use magic_curves::{BondingCurve, OperationSide};

#[account]
#[derive(InitSpace)]
pub struct StakingPool {
    pub coordinator: Pubkey,
    pub coordinator_staking_account: Pubkey,
    pub total_staked: u64,
    pub total_self_staked: u64,
    pub total_shares: u64,
    pub total_self_shares: u64,
    #[max_len(10)]
    pub positions: Vec<StakingPoolShares>,
    pub staking_payout_number: u16,
    #[max_len(10)]
    pub checkpoints_paidout: Vec<CheckpointsPaidOut>,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct CheckpointsPaidOut {
    pub crunch: Pubkey,        // The crunch that triggered the event
    pub checkpoint_index: u16, // Sequence of number of the checkpoint
}

#[account]
#[derive(InitSpace)]
pub struct StakingPoolPayout {
    pub crunch: Pubkey,        // The crunch that triggered the event
    pub checkpoint_index: u16, // Sequence of number of the checkpoint
    pub total_crnch_distributed: u64,
    pub total_crnch_staked: u64,
    #[max_len(100)]
    pub rewards: Vec<StakingReward>,
    pub bump: u8,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct StakingReward {
    pub prize: u64,
    pub staker: Pubkey,
    pub claimed: bool,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone)]
pub struct StakingPoolShares {
    pub staking_account_key: Pubkey,
    pub shares: u64,
    pub crnch_staked: u64,
}

impl StakingPool {
    pub fn new(coordinator: Pubkey, coordinator_staking_account: Pubkey, bump: u8) -> Self {
        Self {
            coordinator,
            coordinator_staking_account,
            total_staked: 0,
            total_self_staked: 0,
            total_shares: 0,
            total_self_shares: 0,
            positions: vec![],
            checkpoints_paidout: vec![],
            staking_payout_number: 0,
            bump: bump,
        }
    }

    pub fn get_index_of_position(&self, staking_account: Pubkey) -> Option<usize> {
        self.positions
            .iter()
            .position(|p| p.staking_account_key == staking_account)
    }

    pub fn get_shares_of_stake_account(&self, staking_account: Pubkey) -> u64 {
        if let Some(index) = self.get_index_of_position(staking_account) {
            return self.positions[index].shares;
        }
        return 0;
    }

    pub fn get_bonding_curve(&self) -> SqrtBondingCurve {
        SqrtBondingCurve::new(SQRT_BONDING_CURVE_SCALE as f64)
    }

    pub fn add_stake(&mut self, staking_account: Pubkey, amount_crnch: u64) -> u64 {
        let bonding_curve = self.get_bonding_curve();
        let shares_bought =
            bonding_curve.calculate_shares_for_tokens(self.total_shares as f64, amount_crnch);

        self.total_shares += shares_bought;
        self.total_staked += amount_crnch;

        if staking_account == self.coordinator_staking_account {
            self.total_self_staked += amount_crnch;
            self.total_self_shares += shares_bought;
        }

        // Either create a new position or update an existing one
        if let Some(position_index) = self.get_index_of_position(staking_account) {
            // Update an existing position
            let position = &mut self.positions[position_index];
            position.shares += shares_bought;
            position.crnch_staked += amount_crnch;
        } else {
            self.positions.push(StakingPoolShares {
                staking_account_key: staking_account,
                shares: shares_bought,
                crnch_staked: amount_crnch,
            });
        }

        shares_bought
    }

    pub fn remove_stake(&mut self, staking_account: Pubkey, amount_shares: u64) -> Result<u64> {
        if let Some(position_index) = self.get_index_of_position(staking_account) {
            let bonding_curve = self.get_bonding_curve();
            let crnch_token_amount = bonding_curve
                .calculate_price_many(self.total_shares, amount_shares, OperationSide::Remove)
                .round() as u64;
            let position = &mut self.positions[position_index];

            // Update total staking statistics
            self.total_staked = match self.total_staked.checked_sub(crnch_token_amount) {
                Some(new_total) => new_total,
                None => {
                    let diff = crnch_token_amount - self.total_staked;
                    if diff <= TOLERANCE {
                        0
                    } else {
                        panic!("Underflow: subtraction of crnch from pool exceeds tolerance by {} tokens", diff);
                    }
                }
            };

            self.total_shares = match self.total_shares.checked_sub(amount_shares) {
                Some(new_total) => new_total,
                None => {
                    let diff = amount_shares - self.total_shares;
                    if diff <= TOLERANCE {
                        0
                    } else {
                        panic!("Underflow: subtraction of shares from pool exceeds tolerance by {} tokens", diff);
                    }
                }
            };

            if staking_account == self.coordinator_staking_account {
                self.total_self_staked = match self
                    .total_self_staked
                    .checked_sub(crnch_token_amount)
                {
                    Some(new_total) => new_total,
                    None => {
                        let diff = crnch_token_amount - self.total_self_staked;
                        if diff <= TOLERANCE {
                            0
                        } else {
                            panic!("Underflow: subtraction of total_self_staked from pool exceeds tolerance by {} tokens", diff);
                        }
                    }
                };
                self.total_self_shares = match self.total_self_shares.checked_sub(amount_shares) {
                    Some(new_total) => new_total,
                    None => {
                        let diff = amount_shares - self.total_self_shares;
                        if diff <= TOLERANCE {
                            0
                        } else {
                            panic!("Underflow: subtraction of total_self_shares from pool exceeds tolerance by {} tokens", diff);
                        }
                    }
                };
            }

            // Check if all shares are being unstaked
            if position.shares <= amount_shares {
                // Remove the position from the array
                self.positions.remove(position_index);
            } else {
                // Reduce the shares in the position
                position.shares -= amount_shares;
                position.crnch_staked -= crnch_token_amount; // Adjust the amount of CRNCH tokens in the position
            }
            Ok(crnch_token_amount)
        } else {
            // Handle the case where the staking account is not found
            Err(ErrorCode::StakingPoolNotFound.into())
        }
    }
}

#[account]
#[derive(InitSpace)]
pub struct StakingPoolGovernance {
    pub total_staked: u64,
    pub total_shares: u64,
    pub bump: u8,
}

impl StakingPoolGovernance {
    pub fn new(bump: u8) -> Self {
        Self {
            total_staked: 0,
            total_shares: 0,
            bump,
        }
    }

    pub fn get_bonding_curve(&self) -> SqrtBondingCurve {
        SqrtBondingCurve::new(SQRT_BONDING_CURVE_SCALE as f64)
    }

    pub fn add_stake(&mut self, _staking_account: Pubkey, amount_crnch: u64) -> u64 {
        let bonding_curve = self.get_bonding_curve();
        let shares_bought =
            bonding_curve.calculate_shares_for_tokens(self.total_shares as f64, amount_crnch);

        self.total_shares += shares_bought;
        self.total_staked += amount_crnch;

        shares_bought
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[allow(deprecated)]
    fn test_add_remove_stake_in_pool() {
        let coordinator_key = Pubkey::new_unique();
        let coordinator_staking_account = Pubkey::new_unique();
        let user_staking_account = Pubkey::new_unique();
        let mut staking_pool = StakingPool::new(coordinator_key, coordinator_staking_account, 0);

        let amount_crunch = 100;
        let amount_crnch_bn = amount_crunch * 10_u64.pow(8);
        staking_pool.add_stake(coordinator_staking_account, amount_crnch_bn);
        assert_eq!(staking_pool.total_shares, 9999993333); // 99.999999999
        assert_eq!(staking_pool.total_staked, amount_crnch_bn);
        assert_eq!(staking_pool.positions.len(), 1);
        assert_eq!(staking_pool.total_self_shares, 9999993333);
        assert_eq!(staking_pool.total_self_staked, amount_crnch_bn);

        let amount_crunch2 = 200;
        let amount_crnch_bn2 = amount_crunch2 * 10_u64.pow(8);
        staking_pool.add_stake(coordinator_staking_account, amount_crnch_bn2);
        assert_eq!(staking_pool.total_shares, 29999820003); // 299.999999996
        assert_eq!(
            staking_pool.total_staked,
            amount_crnch_bn + amount_crnch_bn2
        );
        assert_eq!(staking_pool.positions.len(), 1);
        assert_eq!(staking_pool.total_self_shares, 29999820003);
        assert_eq!(
            staking_pool.total_self_staked,
            amount_crnch_bn + amount_crnch_bn2
        );

        let amount_crunch3 = 100;
        let amount_crnch_bn3 = amount_crunch3 * 10_u64.pow(8);
        staking_pool.add_stake(user_staking_account, amount_crnch_bn3);
        assert_eq!(staking_pool.total_shares, 39999573350); // 399.99999997
        assert_eq!(
            staking_pool.total_staked,
            amount_crnch_bn + amount_crnch_bn2 + amount_crnch_bn3
        );
        assert_eq!(staking_pool.positions.len(), 2);
        assert_eq!(staking_pool.total_self_shares, 29999820003);
        assert_eq!(
            staking_pool.total_self_staked,
            amount_crnch_bn + amount_crnch_bn2
        );

        let amount_crunch4 = 50;
        let amount_crnch_bn4 = amount_crunch4 * 10_u64.pow(8);
        staking_pool
            .remove_stake(user_staking_account, amount_crnch_bn4)
            .unwrap();
        assert_eq!(staking_pool.total_shares, 34999573350);
        assert_eq!(staking_pool.total_staked, 34999859172); // there is some loss. will change this to nor hardcode, but have lossful check
        assert_eq!(staking_pool.positions.len(), 2);
        assert_eq!(staking_pool.total_self_shares, 29999820003);
        assert_eq!(
            staking_pool.total_self_staked,
            amount_crnch_bn + amount_crnch_bn2
        );

        staking_pool
            .remove_stake(user_staking_account, amount_crnch_bn4)
            .unwrap();
        assert_eq!(staking_pool.total_shares, 29999573350);
        assert_eq!(staking_pool.total_staked, 29999753343);
        assert_eq!(staking_pool.positions.len(), 1);
        assert_eq!(staking_pool.total_self_shares, 29999820003);
        assert_eq!(
            staking_pool.total_self_staked,
            amount_crnch_bn + amount_crnch_bn2
        );

        staking_pool
            .remove_stake(
                coordinator_staking_account,
                amount_crnch_bn2 + amount_crnch_bn,
            )
            .unwrap();
        assert_eq!(staking_pool.total_shares, 0);
        assert_eq!(staking_pool.total_staked, 0);
        assert_eq!(staking_pool.positions.len(), 0);
        assert_eq!(staking_pool.total_self_shares, 0);
        assert_eq!(staking_pool.total_self_staked, 0);
    }

    #[test]
    fn test_get_shares_of_stake_account_existing() {
        let coordinator_key = Pubkey::new_unique();
        let coordinator_staking_account = Pubkey::new_unique();
        let user_staking_account = Pubkey::new_unique();
        let mut staking_pool = StakingPool::new(coordinator_key, coordinator_staking_account, 0);
        let amount_crunch = 100;
        let amount_crnch_bn = amount_crunch * 10_u64.pow(8);

        const COORDINATOR_SHARES_EXPECTED: u64 = 9999993333;
        staking_pool.add_stake(coordinator_staking_account, amount_crnch_bn);
        assert_eq!(staking_pool.total_shares, COORDINATOR_SHARES_EXPECTED);
        assert_eq!(staking_pool.positions.len(), 1);
        assert_eq!(staking_pool.total_self_shares, COORDINATOR_SHARES_EXPECTED);

        let amount_crunch2 = 50;
        let amount_crnch_bn2 = amount_crunch2 * 10_u64.pow(8);
        staking_pool.add_stake(user_staking_account, amount_crnch_bn2);

        const STAKING_POOL_TOTAL_SHARES_EXPECTED: u64 = 14999977499;
        assert_eq!(
            staking_pool.total_shares,
            STAKING_POOL_TOTAL_SHARES_EXPECTED
        );
        assert_eq!(staking_pool.positions.len(), 2);

        let shares = staking_pool.get_shares_of_stake_account(user_staking_account);
        assert_eq!(
            shares,
            STAKING_POOL_TOTAL_SHARES_EXPECTED - COORDINATOR_SHARES_EXPECTED
        );
    }
}
