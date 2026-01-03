use anchor_lang::prelude::*;
use bytemuck::{Pod, Zeroable};
use std::str::FromStr;

const MAX_ACTIVE_MODELS: usize = 5000;

#[repr(C)]
pub enum DesiredState {
    START = 0,
    STOP = 1,
}

impl FromStr for DesiredState {
    type Err = String;

    fn from_str(input: &str) -> std::result::Result<DesiredState, String> {
        match input {
            "START" => Ok(DesiredState::START),
            "STOP" => Ok(DesiredState::STOP),
            _ => Err(format!("'{}' is not a valid DesiredState", input)),
        }
    }
}

//38 bytes
#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, PartialEq, Eq)]
#[repr(C)]
pub struct ActiveModel {
    pub model_key: Pubkey,
    pub desired_state: u8,
    pub _padding1: u8,
    pub cruncher_index: u16,
    pub _padding2: u16,
}

//190.032 bytes
#[account(zero_copy)]
#[repr(C)]
pub struct CrunchModelsZeroCopy {
    pub crunch_id: Pubkey,
    pub next_model_id: u16,
    pub models: [ActiveModel; MAX_ACTIVE_MODELS],
}

impl Default for CrunchModelsZeroCopy {
    fn default() -> Self {
        Self {
            crunch_id: Pubkey::default(),
            next_model_id: 0,
            models: [ActiveModel::zeroed(); MAX_ACTIVE_MODELS],
        }
    }
}
