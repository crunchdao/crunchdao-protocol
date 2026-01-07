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

#[cfg(test)]
mod tests {

    use super::*;
    use anchor_lang::prelude::Pubkey;

    use crate::state::crunch_models::DesiredState;

    const DEFAULT_CRUNCHER_INDEX: u16 = 10;

    fn create_active_model() -> ActiveModel {
        ActiveModel {
            model_key: Pubkey::new_unique(),
            cruncher_index: DEFAULT_CRUNCHER_INDEX,
            desired_state: DesiredState::STOP,
        }
    }

    fn create_crunch_models() -> CrunchModels {
        CrunchModels {
            initialized: true,
            bump: 0,
            crunch_id: Pubkey::default(),
            models: vec![create_active_model()],
        }
    }

    #[test]
    pub fn test_upsert() {
        let mut crunch_models = create_crunch_models();

        let desired_state_start = "START";
        let model_key = Pubkey::new_unique();
        let cruncher_index = 11;
        let result =
            crunch_models.upsert_desired_state(cruncher_index, desired_state_start, &model_key, 2);
        assert!(result.is_ok());

        //new model should have been added
        assert_eq!(crunch_models.models.len(), 2);

        let active_model_maybe = crunch_models
            .models
            .iter()
            .find(|m| m.model_key == model_key && m.cruncher_index == cruncher_index);

        assert!(active_model_maybe.is_some());

        let active_model = active_model_maybe.unwrap();
        assert_eq!(active_model.desired_state, DesiredState::START);

        let desired_state_stop = "STOP";
        let result =
            crunch_models.upsert_desired_state(cruncher_index, desired_state_stop, &model_key, 2);
        assert!(result.is_ok());

        assert_eq!(crunch_models.models.len(), 2);

        let active_model_maybe = crunch_models
            .models
            .iter()
            .find(|m| m.model_key == model_key && m.cruncher_index == cruncher_index);
        let active_model = active_model_maybe.unwrap();
        assert_eq!(active_model.desired_state, DesiredState::STOP);
    }

    #[test]
    pub fn test_too_many_models() {
        let mut crunch_models = create_crunch_models();

        let desired_state_start = "START";
        let model_key = Pubkey::new_unique();
        let cruncher_index = DEFAULT_CRUNCHER_INDEX;
        let result =
            crunch_models.upsert_desired_state(cruncher_index, desired_state_start, &model_key, 1);

        assert!(result.is_err());
        let error = result.unwrap_err();

        // Check if it's the specific Anchor error
        match error {
            anchor_lang::error::Error::AnchorError(ae) => {
                assert_eq!(
                    ae.error_code_number,
                    ErrorCode::CruncherAlreadyHasMaxModels as u32
                        + anchor_lang::error::ERROR_CODE_OFFSET
                );
            }
            _ => panic!("Expected AnchorError with CruncherAlreadyHasMaxModels"),
        }
    }
}
