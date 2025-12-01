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

#[account(zero_copy)]
#[repr(C)]
pub struct CoordinatorPoolData {
    pub last_updated_epoch: u64,
    pub claimable_rewards: u64,
    pub coordinators: [Pubkey; MAX_COORDINATORS],
    pub del_state: [DelegationState; MAX_COORDINATORS],
    pub self_del_state: [DelegationState; MAX_COORDINATORS],
    pub events: [Event; MAX_EVENTS],
    pub num_events: u64,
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
pub use advance::AdvancedEpochParams;

mod delegation;
mod rest;
mod rewards;
