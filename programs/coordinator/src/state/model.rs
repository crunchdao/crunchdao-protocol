use std::str::FromStr;

use anchor_lang::prelude::*;

use crate::constants::{MAX_METADATA_FIELD_LENGTH, MAX_MODEL_FIELD_LENGTH, PHALA_MODEL_ID_LENGTH};

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum HardwareType {
    CPU,
    GPU,
}

impl FromStr for HardwareType {
    type Err = String;

    fn from_str(input: &str) -> std::result::Result<HardwareType, String> {
        match input {
            "GPU" => Ok(HardwareType::GPU),
            "CPU" => Ok(HardwareType::CPU),
            _ => Err(format!("'{}' is not a valid HardwareType", input)),
        }
    }
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum DesiredState {
    START,
    STOP,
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

#[account]
#[derive(InitSpace)]
pub struct Model {
    pub bump: u8,
    pub initialized: bool,
    pub owner: Pubkey, //the cruncher that added the model
    pub hardware_type: HardwareType,
    #[max_len(MAX_MODEL_FIELD_LENGTH)]
    pub submission_id: String,
    #[max_len(MAX_MODEL_FIELD_LENGTH)]
    pub resource_id: String,
    #[max_len(MAX_MODEL_FIELD_LENGTH)]
    pub id: String,
    #[max_len(139)]
    pub signature: String,
    #[max_len(MAX_METADATA_FIELD_LENGTH)]
    pub metadata: Vec<u8>,
}


#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum ModelPhalaState {
    STARTED,
    STOPPED,
}

#[account]
#[derive(InitSpace)]
pub struct ModelPhala {
    pub bump: u8,
    pub initialized: bool,
    pub owner: Pubkey, //the cruncher that added the model
    pub state: ModelPhalaState,
    #[max_len(PHALA_MODEL_ID_LENGTH)]
    pub id: String,
    #[max_len(MAX_METADATA_FIELD_LENGTH)]
    pub metadata: Vec<u8>,
}

#[account]
#[derive(InitSpace)]
pub struct CrunchModels {
    pub initialized: bool,
    pub bump: u8,
    pub crunch_id: Pubkey,
    //higher than 290 will cause the program to fail with the following error:
    //Account data size realloc limited to 10240 in inner instructions
    //which is almost consistent with 10240 = 1 (initialized) + 32 (crunch_id) + 290 * (32 + 1 + 2))
    //there is some more overhead for the vec lenght and the discriminator
    #[max_len(290)]
    pub models: Vec<ActiveModel>,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct ActiveModel {
    pub model_key: Pubkey,
    pub desired_state: DesiredState,
    pub cruncher_index: u16,
}
