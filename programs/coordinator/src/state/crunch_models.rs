use crate::errors::ErrorCode;
use anchor_lang::prelude::*;
use std::str::FromStr;

// Re-export types from shared crate
pub use shared::crunch_models::{ActiveModel, CrunchModels, CrunchModelsConfig, DesiredState};

// Extension trait to add coordinator-specific business logic
pub trait CrunchModelsExt {
    fn upsert_desired_state(
        &mut self,
        cruncher_index: u16,
        desired_state: &str,
        model_key: &Pubkey,
        max_models_per_cruncher: u8,
    ) -> Result<()>;
}

impl CrunchModelsExt for CrunchModels {
    fn upsert_desired_state(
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
                let active_models_for_cruncher_count = self
                    .models
                    .iter()
                    .filter(|active_model| active_model.cruncher_index == cruncher_index)
                    .count();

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
