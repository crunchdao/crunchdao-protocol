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

// Account size calculation (fits within Solana's 10 MB limit)
// Single cruncher emission: 16 bytes (u16 + 6 padding + u64) with #[repr(C)]
// Single checkpoint: 1,120 bytes (32 + 8 + 16*50 + 40*2 + 40*5)
// Total: 8 (discriminator) + 8 (last_epoch) + (8 * 215) (checkpoint_counts) + (1,120 * 12 * 215) (checkpoints)
// = 8 + 8 + 1,720 + 2,894,400 = 2,896,136 bytes (~2.76 MB)
pub const EMISSION_CHECKPOINTS_SIZE: usize = 2_896_136;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct CruncherEmission {
    pub cruncher: Pubkey,
    pub reward: u64, //reward is in percentage of fund per epoch
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct ComputeProviderEmission {
    pub compute_provider: Pubkey,
    pub reward: u64, //reward is in percentage of fund per epoch
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct DataProviderEmission {
    pub data_provider: Pubkey,
    pub reward: u64, //reward is in percentage of fund per epoch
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
