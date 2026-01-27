use anchor_lang::prelude::*;
use std::str::FromStr;

// These constants are re-exported from coordinator program
// They must match the values in coordinator/src/constants.rs
pub const MAX_MODEL_FIELD_LENGTH: usize = 100;
pub const MAX_METADATA_FIELD_LENGTH: usize = 250;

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
pub enum ModelHost {
    PHALA,
    AWSECS,
}

#[account]
#[derive(InitSpace)]
pub struct Model {
    pub bump: u8,
    pub initialized: bool,
    pub owner: Pubkey, //the cruncher that added the model
    pub model_host: ModelHost,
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
