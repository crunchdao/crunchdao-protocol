use anchor_lang::prelude::*;
use std::str::FromStr;

#[account]
#[derive(InitSpace)]
pub struct CrunchModelsConfig {
    pub bump: u8,
    pub crunch_models_zerocopy_address: Option<Pubkey>,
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

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct ActiveModel {
    pub model_key: Pubkey,
    pub desired_state: DesiredState,
    pub cruncher_index: u16,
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
