use {
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
    std::mem::size_of,
};

pub const MAX_MODELS_IN_SMALL_POOL: usize = 100;
pub const MAX_MODELS_IN_MEDIUM_POOL: usize = 500;
pub const MAX_MODELS_IN_BIG_POOL: usize = 1000;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum PoolSize {
    Small = 0,
    Medium = 1,
    Big = 2,
}

impl PoolSize {
    pub fn max_models(&self) -> usize {
        match self {
            PoolSize::Small => MAX_MODELS_IN_SMALL_POOL,
            PoolSize::Medium => MAX_MODELS_IN_MEDIUM_POOL,
            PoolSize::Big => MAX_MODELS_IN_BIG_POOL,
        }
    }

    pub fn space(&self) -> usize {
        match self {
            PoolSize::Small => CrunchModelPoolSmall::SIZE,
            PoolSize::Medium => CrunchModelPoolMedium::SIZE,
            PoolSize::Big => CrunchModelPoolBig::SIZE,
        }
    }

    pub fn as_seed(&self) -> u8 {
        *self as u8
    }
}

const DELEGATION_STATE_SIZE: usize = size_of::<Pubkey>() + size_of::<u64>() + size_of::<i64>();

const POOL_HEADER_SIZE: usize = 8 +                     // discriminator
                                size_of::<Pubkey>() +   // crunch
                                size_of::<u64>() +      // staking_threshold
                                size_of::<u64>() +      // c_fac
                                size_of::<u64>() +      // mm_fuc
                                size_of::<u32>() +      // num_models
                                size_of::<u32>(); // _padding

pub const fn calculate_pool_size(max_models: usize) -> usize {
    POOL_HEADER_SIZE + (DELEGATION_STATE_SIZE * max_models)
}

#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, PartialEq, Eq)]
#[repr(C)]
pub struct DelegationState {
    pub model: Pubkey,
    pub total_stake: u64,
    pub delta_stake: i64,
}

macro_rules! define_model_pool {
    ($name:ident, $size:expr) => {
        #[account(zero_copy)]
        #[repr(C)]
        pub struct $name {
            pub crunch: Pubkey,
            pub staking_threshold: u64,
            pub c_fac: u64,
            pub mm_fuc: u64,
            pub num_models: u32,
            pub _padding: u32,
            pub model_stake: [DelegationState; $size],
        }

        impl $name {
            pub const SIZE: usize = calculate_pool_size($size);
            pub const MAX_MODELS: usize = $size;

            pub fn initialize(
                &mut self,
                crunch: Pubkey,
                staking_threshold: u64,
                c_fac: u64,
                mm_fuc: u64,
            ) {
                self.crunch = crunch;
                self.staking_threshold = staking_threshold;
                self.c_fac = c_fac;
                self.mm_fuc = mm_fuc;
                self.num_models = 0;
                self._padding = 0;
            }

            pub fn add_model(&mut self, model: Pubkey, total_stake: u64) -> Result<()> {
                require!(
                    (self.num_models as usize) < $size,
                    CrunchModelPoolError::PoolFull
                );

                let idx = self.num_models as usize;
                self.model_stake[idx] = DelegationState {
                    model,
                    total_stake,
                    delta_stake: 0,
                };
                self.num_models += 1;

                Ok(())
            }

            pub fn get_active_models(&self) -> &[DelegationState] {
                &self.model_stake[..self.num_models as usize]
            }

            pub fn get_model(&self, index: usize) -> Option<&DelegationState> {
                if index < self.num_models as usize {
                    Some(&self.model_stake[index])
                } else {
                    None
                }
            }

            pub fn get_model_mut(&mut self, index: usize) -> Option<&mut DelegationState> {
                if index < self.num_models as usize {
                    Some(&mut self.model_stake[index])
                } else {
                    None
                }
            }
        }
    };
}

define_model_pool!(CrunchModelPoolSmall, MAX_MODELS_IN_SMALL_POOL);
define_model_pool!(CrunchModelPoolMedium, MAX_MODELS_IN_MEDIUM_POOL);
define_model_pool!(CrunchModelPoolBig, MAX_MODELS_IN_BIG_POOL);

pub fn get_pool_size_from_account(account_data_len: usize) -> Option<PoolSize> {
    match account_data_len {
        len if len == CrunchModelPoolSmall::SIZE => Some(PoolSize::Small),
        len if len == CrunchModelPoolMedium::SIZE => Some(PoolSize::Medium),
        len if len == CrunchModelPoolBig::SIZE => Some(PoolSize::Big),
        _ => None,
    }
}

#[error_code]
pub enum CrunchModelPoolError {
    #[msg("Pool is full, cannot add more models")]
    PoolFull,
    #[msg("Invalid pool size for this account")]
    InvalidPoolSize,
    #[msg("Model not found in pool")]
    ModelNotFound,
}
