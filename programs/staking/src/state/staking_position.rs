use anchor_lang::prelude::*;

#[repr(u8)]
#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum PositionState {
    UNLOCKED,
    LOCKING,
    LOCKED,
}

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
    pub activation_epoch: u64,
    pub unlocking_start: Option<u64>,
    pub shares_acquired: u64,
    pub target_with_parameters: TargetWithParameters,
}

impl StakingPosition {
    pub fn get_current_position(&self, current_epoch: u64) -> Result<PositionState> {
        if current_epoch < self.activation_epoch {
            Ok(PositionState::LOCKING)
        } else {
            match self.unlocking_start {
                None => Ok(PositionState::LOCKED),
                Some(_unlocking_start) => {
                    // If the unlock is signalled by being written then we immediately unlock the position
                    Ok(PositionState::UNLOCKED)
                }
            }
        }
    }

    /**
     * Two positions are equivalent if they have the same state for the current and previous
     * epoch. This is because we never check the state of a position for epochs further in
     * the past than 1 epoch. An exception to this rule is claimimng rewards in integrity
     * pool, therefore `pool_authority` should ensure rewards have been claimed before
     * allowing merging positions.
     */
    pub fn is_equivalent(&self, other: &StakingPosition, current_epoch: u64) -> bool {
        self.get_current_position(current_epoch) == other.get_current_position(current_epoch)
            && self.get_current_position(current_epoch.saturating_sub(1))
                == other.get_current_position(current_epoch.saturating_sub(1))
            && self.target_with_parameters == other.target_with_parameters
    }

    pub fn is_voting(&self) -> bool {
        matches!(
            self.target_with_parameters,
            TargetWithParameters::Governance
        )
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Debug, Clone, Copy, PartialEq, Eq)]
#[cfg_attr(test, derive(Hash))]
pub enum TargetWithParameters {
    Coordinator { coordinator: Pubkey },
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

    pub fn add_stake(
        &mut self,
        epoch: u64,
        crnch_staked: u64,
        shares: u64,
        target: TargetWithParameters,
    ) {
        self.total_crnch_staked += crnch_staked;
        msg!("add_stake total_crnch_staked: {}", self.total_crnch_staked);
        //just push a new position for now even it might have the same target already
        self.positions.push(StakingPosition {
            activation_epoch: epoch + 1,
            crnch_staked: crnch_staked,
            shares_acquired: shares,
            target_with_parameters: target,
            unlocking_start: None,
        });
    }

    /*pub fn remove_stake(&mut self, staking_pool_key: Pubkey, shares: u64) -> Result<u64> {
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
    }*/
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[allow(deprecated)]
    fn test_staking_positions() {
        let coordinator1 = Pubkey::new_unique();
        let coordinator2 = Pubkey::new_unique();
        let epoch = 0;

        let mut staking_positions = StakingPositions::new(Pubkey::default(), 0);
        staking_positions.add_stake(
            epoch,
            100,
            100,
            TargetWithParameters::Coordinator {
                coordinator: coordinator1,
            },
        );
        assert_eq!(staking_positions.total_crnch_staked, 100);
        assert_eq!(staking_positions.positions.len(), 1);
        assert_eq!(staking_positions.positions[0].crnch_staked, 100);
        assert_eq!(staking_positions.positions[0].shares_acquired, 100);

        staking_positions.add_stake(
            epoch,
            200,
            200,
            TargetWithParameters::Coordinator {
                coordinator: coordinator2,
            },
        );
        assert_eq!(staking_positions.total_crnch_staked, 300);
        assert_eq!(staking_positions.positions.len(), 2);
        assert_eq!(staking_positions.positions[0].crnch_staked, 100);
        assert_eq!(staking_positions.positions[0].shares_acquired, 100);
        assert_eq!(staking_positions.positions[1].crnch_staked, 200);
        assert_eq!(staking_positions.positions[1].shares_acquired, 200);

        /*
        //TODO bring back remove stake or something similar when undelegating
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
        assert_eq!(staking_positions.positions.len(), 0);*/
    }
}
