use anchor_lang::prelude::*;

//TODO: revisit this when doing the governance
//In Pyth this is solved by creating a TargetMetadata account that does this bookkeeping
//https://github.com/pyth-network/governance/blob/main/staking/programs/staking/src/state/target.rs#L15
//check remarks https://github.com/crunchdao/crunchdao-protocol/pull/172#discussion_r2439057539

#[account]
#[derive(InitSpace)]
pub struct StakingPoolGovernance {
    pub total_staked: u64,
    pub bump: u8,
}

impl StakingPoolGovernance {
    pub fn new(bump: u8) -> Self {
        Self {
            total_staked: 0,
            bump,
        }
    }

    pub fn add_stake(&mut self, _staking_account: Pubkey, amount_crnch: u64) -> u64 {
        self.total_staked += amount_crnch;

        self.total_staked
    }
}
