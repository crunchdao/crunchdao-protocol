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
// Single emission: 40 bytes (Pubkey + u64)
// Single checkpoint: 2,320 bytes (32 + 8 + 40*50 + 40*2 + 40*5)
// Total: 8 (discriminator) + 8 (last_epoch) + (8 * 215) (checkpoint_counts) + (2,320 * 12 * 215) (checkpoints)
// = 8 + 8 + 1,720 + 5,990,400 = 5,992,136 bytes (~5.71 MB)
pub const EMISSION_CHECKPOINTS_SIZE: usize = 5_992_136;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct CruncherEmission {
    pub cruncher: Pubkey,
    pub reward: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct ComputeProviderEmission {
    pub compute_provider: Pubkey,
    pub reward: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct DataProviderEmission {
    pub data_provider: Pubkey,
    pub reward: u64,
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
pub struct EmissionCheckpoints {
    pub last_epoch: u64,
    pub checkpoint_events: EmissionCheckpointEvent,
}
