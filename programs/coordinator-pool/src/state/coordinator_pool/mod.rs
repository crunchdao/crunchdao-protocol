use {
    super::event::Event,
    crate::{
        constants::{MAX_COORDINATORS, MAX_EVENTS},
        state::season::Season,
    },
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
};

// record of delegation state for an epoch
#[derive(
    AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq, Default,
)]
#[repr(C)]
pub struct DelegationState {
    // total delegation at the beginning of the epoch
    pub total_delegation: u64,
    // amount of delegate/undelegate during the epoch
    // will take effect at the end of the epoch
    pub delta_delegation: i64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct CoordinatorEmissionConfig {
    pub coordinator_pct: u64,
    pub staker_pct: u64,
    pub crunch_fund_pct: u64,
}

impl Default for CoordinatorEmissionConfig {
    fn default() -> Self {
        Self {
            coordinator_pct: 500_000_000,
            staker_pct: 400_000_000,
            crunch_fund_pct: 100_000_000,
        }
    }
}

#[account(zero_copy)]
#[repr(C)]
pub struct CoordinatorPoolData {
    pub last_updated_epoch: u64,
    pub claimable_rewards: u64,
    pub coordinators: [Pubkey; MAX_COORDINATORS],
    pub del_state: [DelegationState; MAX_COORDINATORS],
    pub self_del_state: [DelegationState; MAX_COORDINATORS],
    pub coordinator_emissions_config: [CoordinatorEmissionConfig; MAX_COORDINATORS],
    pub events: [Event; MAX_EVENTS],
    pub num_events: u64,
}

#[cfg(test)]
impl Default for CoordinatorPoolData {
    fn default() -> Self {
        Self {
            last_updated_epoch: 0,
            claimable_rewards: 0,
            coordinators: [Pubkey::default(); MAX_COORDINATORS],
            del_state: [DelegationState::default(); MAX_COORDINATORS],
            self_del_state: [DelegationState::default(); MAX_COORDINATORS],
            coordinator_emissions_config: [CoordinatorEmissionConfig::default(); MAX_COORDINATORS],
            events: [Event::default(); MAX_EVENTS],
            num_events: 0,
        }
    }
}

impl CoordinatorPoolData {
    pub fn get_total_stake(&self) -> u64 {
        let mut total_stake: u64 = 0;
        for i in 0..MAX_COORDINATORS {
            total_stake +=
                self.self_del_state[i].total_delegation + self.del_state[i].total_delegation;
        }
        total_stake
    }

    pub fn get_total_season_stake(&self, season: Season) -> u64 {
        let mut total_stake: u64 = 0;
        for index in season.coordinators.iter() {
            let i = *index as usize;
            total_stake += self.self_del_state[i].total_delegation;
            total_stake += self.del_state[i].total_delegation;
        }
        total_stake
    }
}

pub mod advance;
pub use advance::AdvanceEpochParams;

mod bucket;
mod delegation;
mod rest;
mod rewards;
