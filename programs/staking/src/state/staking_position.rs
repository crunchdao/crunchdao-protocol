use crate::errors::ErrorCode;
use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct StakingPositions {
    pub stake_account_key: Pubkey, // Owner of the staker account

    #[max_len(110)] //max with current StakingPosition size of 89 bytes
    pub positions: Vec<StakingPosition>,
    pub total_crnch_staked: u64,
    pub bump: u8,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone)]
pub struct StakingPosition {
    pub crnch_staked: u64,
    pub epoch_created: u64,
    pub shares_acquired: u64,
    // this is deprecated, kept for backward compatibility, is now replaced with target_with_parameters
    pub staking_pool_key: Pubkey,
    pub target_with_parameters: TargetWithParameters,
}

#[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Debug, Clone, Copy, PartialEq, Eq)]
#[cfg_attr(test, derive(Hash))]
pub enum TargetWithParameters {
    StakingPool { staking_pool: Pubkey },
    Governance,
}

impl StakingPositions {
    pub fn new(stake_account_key: Pubkey, bump: u8) -> Self {
        Self {
            stake_account_key,
            positions: vec![],
            total_crnch_staked: 0,
            bump: bump,
        }
    }

    pub fn has_target_with_parameters_exposure(
        &self,
        target: TargetWithParameters,
    ) -> Result<bool> {
        for position in &self.positions {
            if position.target_with_parameters == target {
                return Ok(true);
            }
        }
        Ok(false)
    }

    pub fn get_index_of_position(&self, staking_pool_key: Pubkey) -> Option<usize> {
        self.positions
            .iter()
            .position(|p| p.staking_pool_key == staking_pool_key)
    }

    pub fn add_stake(
        &mut self,
        staking_pool_key: Pubkey,
        epoch: u64,
        crnch_staked: u64,
        shares: u64,
        target: TargetWithParameters,
    ) {
        self.total_crnch_staked += crnch_staked;
        // Either create a new position or update an existing one
        if let Some(position_index) = self.get_index_of_position(staking_pool_key) {
            let position = &mut self.positions[position_index];
            position.crnch_staked += crnch_staked;
            position.shares_acquired += shares;
        } else {
            self.positions.push(StakingPosition {
                staking_pool_key: staking_pool_key,
                epoch_created: epoch,
                crnch_staked: crnch_staked,
                shares_acquired: shares,
                target_with_parameters: target,
            });
        }
    }

    pub fn remove_stake(&mut self, staking_pool_key: Pubkey, shares: u64) -> Result<u64> {
        if let Some(position_index) = self.get_index_of_position(staking_pool_key) {
            let position = &mut self.positions[position_index];
            let crnch_freed = (position.crnch_staked as f64
                * (shares as f64 / position.shares_acquired as f64))
                .round() as u64;
            self.total_crnch_staked -= crnch_freed;
            position.shares_acquired -= shares;
            position.crnch_staked -= crnch_freed;
            if position.shares_acquired <= 0 {
                self.positions.remove(position_index);
            }
            Ok(crnch_freed)
        } else {
            Err(ErrorCode::StakingPoolPositionNotFound.into())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[allow(deprecated)]
    fn test_staking_positions() {
        let pool1 = Pubkey::new_unique();
        let pool2 = Pubkey::new_unique();
        let epoch = 0;

        let mut staking_positions = StakingPositions::new(Pubkey::default(), 0);
        staking_positions.add_stake(
            pool1,
            epoch,
            100,
            100,
            TargetWithParameters::StakingPool {
                staking_pool: pool1,
            },
        );
        assert_eq!(staking_positions.total_crnch_staked, 100);
        assert_eq!(staking_positions.positions.len(), 1);
        assert_eq!(staking_positions.positions[0].crnch_staked, 100);
        assert_eq!(staking_positions.positions[0].shares_acquired, 100);

        staking_positions.add_stake(
            pool2,
            epoch,
            200,
            200,
            TargetWithParameters::StakingPool {
                staking_pool: pool1,
            },
        );
        assert_eq!(staking_positions.total_crnch_staked, 300);
        assert_eq!(staking_positions.positions.len(), 2);
        assert_eq!(staking_positions.positions[0].crnch_staked, 100);
        assert_eq!(staking_positions.positions[0].shares_acquired, 100);
        assert_eq!(staking_positions.positions[1].crnch_staked, 200);
        assert_eq!(staking_positions.positions[1].shares_acquired, 200);

        let crunch_freed1 = staking_positions.remove_stake(pool1, 50).unwrap();
        assert_eq!(crunch_freed1, 50);
        assert_eq!(staking_positions.total_crnch_staked, 250);
        assert_eq!(staking_positions.positions.len(), 2);
        assert_eq!(staking_positions.positions[0].crnch_staked, 50);
        assert_eq!(staking_positions.positions[0].shares_acquired, 50);
        assert_eq!(staking_positions.positions[1].crnch_staked, 200);
        assert_eq!(staking_positions.positions[1].shares_acquired, 200);

        let crunch_freed2 = staking_positions.remove_stake(pool1, 50).unwrap();
        assert_eq!(crunch_freed2, 50);
        assert_eq!(staking_positions.total_crnch_staked, 200);
        assert_eq!(staking_positions.positions.len(), 1);
        assert_eq!(staking_positions.positions[0].crnch_staked, 200);
        assert_eq!(staking_positions.positions[0].shares_acquired, 200);

        let crunch_freed3 = staking_positions.remove_stake(pool2, 200).unwrap();
        assert_eq!(crunch_freed3, 200);
        assert_eq!(staking_positions.total_crnch_staked, 0);
        assert_eq!(staking_positions.positions.len(), 0);
    }
}
