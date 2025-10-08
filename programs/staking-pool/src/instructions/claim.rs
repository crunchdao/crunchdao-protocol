use anchor_lang::prelude::*;

use crate::constants::*;
use crate::state::event::Event;
use bytemuck::{Pod, Zeroable};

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
pub struct StakingPoolData {
    pub coordinators: [Pubkey; MAX_COORDINATORS],
    pub coordinator_stake_accounts: [Pubkey; MAX_COORDINATORS],
    pub last_updated_epoch: u64,
    pub claimable_rewards: u64,
    pub del_state: [DelegationState; MAX_COORDINATORS],
    pub self_del_state: [DelegationState; MAX_COORDINATORS],
    pub events: [Event; MAX_EVENTS],
    pub num_events: u64,
    pub num_slash_events: [u64; MAX_COORDINATORS],
}

impl StakingPoolData {
    // Allow 2 MB of data
    pub const LEN: usize = 2 * 1024 * 1024;
}
