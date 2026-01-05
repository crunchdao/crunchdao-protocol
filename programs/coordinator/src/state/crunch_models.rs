use crate::errors::ErrorCode;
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

impl CrunchModels {
    pub fn upsert_desired_state(
        &mut self,
        cruncher_index: u16,
        desired_state: &str,
        model_key: &Pubkey,
        max_models_per_cruncher: u8,
    ) -> Result<()> {
        let model_by_model_id_index_option = self.models.iter().position(|active_model| {
            active_model.cruncher_index == cruncher_index && active_model.model_key == *model_key
        });

        match model_by_model_id_index_option {
            Some(_) => {
                if desired_state.trim().len() > 0 {
                    let active_model = &mut self.models[model_by_model_id_index_option.unwrap()];
                    active_model.desired_state = DesiredState::from_str(&desired_state).unwrap();
                    msg!("Updating model {} to state {}", model_key, desired_state);
                }
            }
            None => {
                //this is the path for adding a new model for a cruncher
                //this assumes that when you add a model you always set the desired state
                let active_models_for_cruncher_count = self
                    .models
                    .iter()
                    .filter(|active_model| active_model.cruncher_index == cruncher_index)
                    .count();

                //only add the model if we are not at max models for the cruncher
                if active_models_for_cruncher_count >= max_models_per_cruncher.into() {
                    return Err(ErrorCode::CruncherAlreadyHasMaxModels.into());
                }

                let active_model = ActiveModel {
                    model_key: *model_key,
                    desired_state: DesiredState::from_str(&desired_state).unwrap(),
                    cruncher_index: cruncher_index,
                };
                self.models.push(active_model);
            }
        }
        Ok(())
    }
}
