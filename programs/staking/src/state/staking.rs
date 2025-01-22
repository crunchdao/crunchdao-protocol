use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct StakingPositions {
    pub stake_account_key: Pubkey, // Owner of the staker account
    #[max_len(10)]
    pub positions: Vec<StakingPosition>,
    pub total_crnch_staked: u64,
    pub bump: u8,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone)]
pub struct StakingPosition {
    pub staking_pool_key: Pubkey,
    pub crnch_staked: u64,
    pub shares_aquired: u64,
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

    pub fn get_index_of_position(&self, staking_pool_key: Pubkey) -> Option<usize> {
        self.positions
            .iter()
            .position(|p| p.staking_pool_key == staking_pool_key)
    }

    pub fn add_stake(&mut self, staking_pool_key: Pubkey, crnch_staked: u64, shares: u64) {
        self.total_crnch_staked += crnch_staked;
        // Either create a new position or update an existing one
        if let Some(position_index) = self.get_index_of_position(staking_pool_key) {
            let position = &mut self.positions[position_index];
            position.crnch_staked += crnch_staked;
            position.shares_aquired += shares;
        } else {
            self.positions.push(StakingPosition {
                staking_pool_key: staking_pool_key,
                crnch_staked: crnch_staked,
                shares_aquired: shares,
            });
        }
    }

    pub fn remove_stake(&mut self, staking_pool_key: Pubkey, shares: u64) -> u64 {
        if let Some(position_index) = self.get_index_of_position(staking_pool_key) {
            let position = &mut self.positions[position_index];
            let crnch_freed = (position.crnch_staked as f64 * (shares as f64 / position.shares_aquired as f64)).round() as u64;
            self.total_crnch_staked -= crnch_freed;
            position.shares_aquired -= shares;
            position.crnch_staked -= crnch_freed;
            if position.shares_aquired <= 0 {
                self.positions.remove(position_index);
            }
            crnch_freed
        } else {
            panic!("Staking pool not found in positions.");
        }
    }
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone)]
pub struct StakingPoolCrunchEndEvent {
    pub crunch: Pubkey,    // The crunch that triggered the event
    pub crunch_number: u8, // Sequence of number of the crunch
    pub total_crnch_distributed: u64,
    pub total_crnch_staked: u64,
}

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
    #[max_len(10)]
    pub events: Vec<StakingPoolCrunchEndEvent>,
    pub bump: u8,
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
            events: vec![],
            bump: bump,
        }
    }
    pub fn bonding_curve(&self, _x: u64) -> Result<u64> {
        // TODO: Implement bonding curve, for now it is one share=1 crnch
        Ok(1)
    }

    pub fn get_index_of_position(&self, staking_account: Pubkey) -> Option<usize> {
        self.positions
            .iter()
            .position(|p| p.staking_account_key == staking_account)
    }

    pub fn get_shares_of_stake_account(&self, staking_account: Pubkey) -> u64 {
        let index = self.get_index_of_position(staking_account);
        if index.is_some() {
            return self.positions[index.unwrap()].shares;
        }
        return 0;
    }

    pub fn add_stake(&mut self, staking_account: Pubkey, amount_crnch: u64) -> u64 {
        // TODO: Implement bonding curve, for now it is one share=1 crnch
        let shares = amount_crnch * self.bonding_curve(amount_crnch).unwrap();
        self.total_shares += shares;
        self.total_staked += amount_crnch;

        if staking_account == self.coordinator_staking_account {
            self.total_self_staked += amount_crnch;
            self.total_self_shares += shares;
        }

        // Either create a new position or update an existing one
        if let Some(position_index) = self.get_index_of_position(staking_account) {
            // Update an existing position
            let position = &mut self.positions[position_index];
            position.shares += shares;
            position.crnch_staked += amount_crnch;
        } else {
            self.positions.push(StakingPoolShares {
                staking_account_key: staking_account,
                shares: shares,
                crnch_staked: amount_crnch,
            });
        }

        shares
    }

    pub fn remove_stake(&mut self, staking_account: Pubkey, amount_shares: u64) -> u64 {
        if let Some(position_index) = self.get_index_of_position(staking_account) {
            // TODO: Implement bonding curve, for now it is one share=1 crnch
            let crnch_token_amount = amount_shares * self.bonding_curve(amount_shares).unwrap();

            let position = &mut self.positions[position_index];

            // Update total staking statistics
            self.total_staked -= crnch_token_amount;
            self.total_shares -= amount_shares;

            if staking_account == self.coordinator_staking_account {
                self.total_self_staked -= crnch_token_amount;
                self.total_self_shares -= amount_shares;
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
            crnch_token_amount
        } else {
            // Handle the case where the staking account is not found
            panic!("Staking account not found in positions.");
        }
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

        staking_pool.add_stake(coordinator_staking_account, 100);
        assert_eq!(staking_pool.total_shares, 100);
        assert_eq!(staking_pool.total_staked, 100);
        assert_eq!(staking_pool.positions.len(), 1);
        assert_eq!(staking_pool.total_self_shares, 100);
        assert_eq!(staking_pool.total_self_staked, 100);

        staking_pool.add_stake(coordinator_staking_account, 200);
        assert_eq!(staking_pool.total_shares, 300);
        assert_eq!(staking_pool.total_staked, 300);
        assert_eq!(staking_pool.positions.len(), 1);
        assert_eq!(staking_pool.total_self_shares, 300);
        assert_eq!(staking_pool.total_self_staked, 300);

        staking_pool.add_stake(user_staking_account, 100);
        assert_eq!(staking_pool.total_shares, 400);
        assert_eq!(staking_pool.total_staked, 400);
        assert_eq!(staking_pool.positions.len(), 2);
        assert_eq!(staking_pool.total_self_shares, 300);
        assert_eq!(staking_pool.total_self_staked, 300);

        staking_pool.remove_stake(user_staking_account, 50);
        assert_eq!(staking_pool.total_shares, 350);
        assert_eq!(staking_pool.total_staked, 350);
        assert_eq!(staking_pool.positions.len(), 2);
        assert_eq!(staking_pool.total_self_shares, 300);
        assert_eq!(staking_pool.total_self_staked, 300);

        staking_pool.remove_stake(user_staking_account, 50);
        assert_eq!(staking_pool.total_shares, 300);
        assert_eq!(staking_pool.total_staked, 300);
        assert_eq!(staking_pool.positions.len(), 1);
        assert_eq!(staking_pool.total_self_shares, 300);
        assert_eq!(staking_pool.total_self_staked, 300);

        staking_pool.remove_stake(coordinator_staking_account, 300);
        assert_eq!(staking_pool.total_shares, 0);
        assert_eq!(staking_pool.total_staked, 0);
        assert_eq!(staking_pool.positions.len(), 0);
        assert_eq!(staking_pool.total_self_shares, 0);
        assert_eq!(staking_pool.total_self_staked, 0);
    }

    #[test]
    #[allow(deprecated)]
    fn test_staking_positions() {
        let pool1 = Pubkey::new_unique();
        let pool2 = Pubkey::new_unique();

        let mut staking_positions = StakingPositions::new(Pubkey::default(), 0);
        staking_positions.add_stake(pool1, 100, 100);
        assert_eq!(staking_positions.total_crnch_staked, 100);
        assert_eq!(staking_positions.positions.len(), 1);
        assert_eq!(staking_positions.positions[0].crnch_staked, 100);
        assert_eq!(staking_positions.positions[0].shares_aquired, 100);

        staking_positions.add_stake(pool2, 200, 200);
        assert_eq!(staking_positions.total_crnch_staked, 300);
        assert_eq!(staking_positions.positions.len(), 2);
        assert_eq!(staking_positions.positions[0].crnch_staked, 100);
        assert_eq!(staking_positions.positions[0].shares_aquired, 100);
        assert_eq!(staking_positions.positions[1].crnch_staked, 200);
        assert_eq!(staking_positions.positions[1].shares_aquired, 200);

        let crunch_freed1 = staking_positions.remove_stake(pool1, 50);
        assert_eq!(crunch_freed1, 50); 
        assert_eq!(staking_positions.total_crnch_staked, 250);
        assert_eq!(staking_positions.positions.len(), 2);
        assert_eq!(staking_positions.positions[0].crnch_staked, 50);
        assert_eq!(staking_positions.positions[0].shares_aquired, 50);
        assert_eq!(staking_positions.positions[1].crnch_staked, 200);
        assert_eq!(staking_positions.positions[1].shares_aquired, 200);

        let crunch_freed2 = staking_positions.remove_stake(pool1, 50);
        assert_eq!(crunch_freed2, 50); 
        assert_eq!(staking_positions.total_crnch_staked, 200);
        assert_eq!(staking_positions.positions.len(), 1);
        assert_eq!(staking_positions.positions[0].crnch_staked, 200);
        assert_eq!(staking_positions.positions[0].shares_aquired, 200);

        let crunch_freed3 = staking_positions.remove_stake(pool2, 200);
        assert_eq!(crunch_freed3, 200); 
        assert_eq!(staking_positions.total_crnch_staked, 0);
        assert_eq!(staking_positions.positions.len(), 0);
    }
}
