use {
    crate::constants::MAX_COORDINATORS,
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
};

// Maximum number of participants per checkpoint
pub const MAX_CRUNCHERS_PER_CHECKPOINT: usize = 50;
pub const MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT: usize = 2;
pub const MAX_DATA_PROVIDERS_PER_CHECKPOINT: usize = 5;
pub const MAX_CHECKPOINTS_PER_COORDINATOR: usize = 12; // Ring buffer of last 12 checkpoints

pub const EMISSION_CHECKPOINTS_SIZE: usize = 5_987_336; // Size of EmissionCheckpointsBuffer struct with pubkeys in rewards for crunchers

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct CruncherEmission {
    pub reward: u64, //reward is in percentage of fund per epoch
    pub cruncher_index: u32,
    pub _padding: [u8; 4],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct ComputeProviderEmission {
    pub reward: u64, //reward is in percentage of fund per epoch
    pub compute_provider: u32,
    pub _padding: [u8; 4],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct DataProviderEmission {
    pub reward: u64, //reward is in percentage of fund per epoch
    pub data_provider: u32,
    pub _padding: [u8; 4],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct EmissionCheckpoint {
    pub crunch: Pubkey,
    pub epoch: u64,
    pub crunchers: [CruncherEmission; MAX_CRUNCHERS_PER_CHECKPOINT],
    pub compute_providers: [ComputeProviderEmission; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT],
    pub data_providers: [DataProviderEmission; MAX_DATA_PROVIDERS_PER_CHECKPOINT],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct EmissionCheckpointEvent {
    pub checkpoint_counts: [u64; MAX_COORDINATORS],
    pub checkpoints: [[EmissionCheckpoint; MAX_CHECKPOINTS_PER_COORDINATOR]; MAX_COORDINATORS],
}

#[account(zero_copy)]
#[repr(C)]
pub struct EmissionCheckpointsBuffer {
    pub last_processed_epoch: u64,
    pub checkpoint_events: EmissionCheckpointEvent,
}

impl Default for EmissionCheckpointsBuffer {
    fn default() -> Self {
        unsafe { std::mem::zeroed() }
    }
}
