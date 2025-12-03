use {
    crate::constants::MAX_COORDINATORS,
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
};

// Maximum number of participants per checkpoint
pub const MAX_CRUNCHERS_PER_CHECKPOINT: usize = 200;
pub const MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT: usize = 2;
pub const MAX_DATA_PROVIDERS_PER_CHECKPOINT: usize = 10;
pub const MAX_CHECKPOINTS_PER_COORDINATOR: usize = 52; // This will be a ring buffer of the last 52 checkpoints (1 year if weekly)

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct CruncherEmission {
    pub cruncher: Pubkey, // should we also work with the cruncher_index here?
    pub reward: u64,
    pub claimed: u8, // 0 = false, 1 = true (u8 is used because bool doesn't implement Pod)
    pub _padding: [u8; 7], // Padding for alignment
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct ComputeProviderEmission {
    pub compute_provider: Pubkey,
    pub reward: u64,
    pub claimed: u8, // 0 = false, 1 = true (u8 is used because bool doesn't implement Pod)
    pub _padding: [u8; 7], // Padding for alignment
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct DataProviderEmission {
    pub data_provider: Pubkey,
    pub reward: u64,
    pub claimed: u8, // 0 = false, 1 = true (u8 is used because bool doesn't implement Pod)
    pub _padding: [u8; 7], // Padding for alignment
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct EmissionCheckpoint {
    pub crunch: Pubkey,
    pub checkpoint_index: u16,
    pub _padding: [u8; 6], // Padding for alignment
    pub crunchers: [CruncherEmission; MAX_CRUNCHERS_PER_CHECKPOINT],
    pub compute_providers: [ComputeProviderEmission; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT],
    pub data_providers: [DataProviderEmission; MAX_DATA_PROVIDERS_PER_CHECKPOINT],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct EmissionCheckpointEvent {
    pub checkpoint_count: u64,
    pub checkpoints: [[EmissionCheckpoint; MAX_CHECKPOINTS_PER_COORDINATOR]; MAX_COORDINATORS],
}

#[account(zero_copy)]
#[repr(C)]
pub struct EmissionCheckpoints {
    pub last_epoch: u64,
    pub checkpoint_events: EmissionCheckpointEvent,
}
