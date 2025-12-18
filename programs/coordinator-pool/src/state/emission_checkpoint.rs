use {
    crate::constants::MAX_COORDINATORS,
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
};

// Maximum number of participants per checkpoint
//in practive we cannot reach that because the instruction size limits will be hit first at < 20  crunchers
pub const MAX_CRUNCHERS_PER_CHECKPOINT: usize = 20;
pub const MAX_PROVIDERS_PER_CHECKPOINT: usize = 2;
pub const MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT: usize = MAX_PROVIDERS_PER_CHECKPOINT;
pub const MAX_DATA_PROVIDERS_PER_CHECKPOINT: usize = MAX_PROVIDERS_PER_CHECKPOINT;

pub const MAX_CHECKPOINTS_PER_COORDINATOR: usize = 12; // Ring buffer of last 12 checkpoints

#[derive(
    AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, Zeroable, Pod, Eq, Debug, PartialEq,
)]
#[repr(C)]
pub struct CruncherReward {
    pub reward_pct: u64, //reward is in percentage of fund per epoch
    pub cruncher_index: u32,
    pub _padding: [u8; 4],
}

#[derive(
    AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, Zeroable, Pod, Eq, Debug, PartialEq,
)]
#[repr(C)]
pub struct ProviderReward {
    pub reward_pct: u64,  // reward is in percentage of fund per epoch
    pub provider: Pubkey, // Changed from u32 to Pubkey (32 bytes)
}

// Type aliases for clarity - both compute and data providers use the same struct
pub type ComputeProviderReward = ProviderReward;
pub type DataProviderReward = ProviderReward;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct EmissionCheckpoint {
    pub crunch: Pubkey,
    pub epoch: u64,
    pub crunchers: [CruncherReward; MAX_CRUNCHERS_PER_CHECKPOINT],
    pub compute_providers: [ProviderReward; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT],
    pub data_providers: [ProviderReward; MAX_DATA_PROVIDERS_PER_CHECKPOINT],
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
