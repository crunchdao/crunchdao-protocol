use crate::constants::*;
use crate::sqrt_bonding_curve::SqrtBondingCurve;
use anchor_lang::prelude::*;

//TODO: revisit this when doing the governance
//in Pyth this this solved by creating a TargetMetadata account that does this bookkeeping
//https://github.com/pyth-network/governance/blob/main/staking/programs/staking/src/state/target.rs#L15
//check remarks https://github.com/crunchdao/crunchdao-protocol/pull/172#discussion_r2439057539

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
