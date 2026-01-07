use crate::errors::ErrorCode;
use anchor_lang::prelude::*;
use bytemuck::{Pod, Zeroable};
use std::str::FromStr;

pub const MAX_ACTIVE_MODELS: usize = 5000;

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

impl Default for ActiveModel {
    fn default() -> Self {
        Self {
            model_key: Pubkey::default(),
            desired_state: 0,
            _padding1: 0,
            cruncher_index: 0,
            _padding2: 0,
        }
    }
}

//190.032 bytes
#[account(zero_copy)]
#[repr(C)]
pub struct CrunchModelsZeroCopy {
    pub crunch_id: Pubkey,
    pub next_model_index: u16,
    pub models: [ActiveModel; MAX_ACTIVE_MODELS],
}

impl Default for CrunchModelsZeroCopy {
    fn default() -> Self {
        // Use a zeroed instance to avoid allocating the large models array on the stack.
        unsafe { core::mem::zeroed() }
    }
}

impl CrunchModelsZeroCopy {
    pub fn upsert_desired_state(
        &mut self,
        cruncher_index: u16,
        desired_state: &str,
        model_key: &Pubkey,
        max_models_per_cruncher: u8,
    ) -> Result<()> {
        let model_slice = &self.models[..self.next_model_index as usize];
        let model_by_model_id_index_option = model_slice.iter().position(|active_model| {
            active_model.cruncher_index == cruncher_index && active_model.model_key == *model_key
        });

        match model_by_model_id_index_option {
            Some(index) => {
                if desired_state.trim().len() > 0 {
                    let desired_state_value = DesiredState::from_str(&desired_state).unwrap() as u8;
                    let active_model = &mut self.models[index];
                    active_model.desired_state = desired_state_value;
                }
            }
            None => {
                let active_models_for_cruncher_count = model_slice
                    .iter()
                    .filter(|active_model| active_model.cruncher_index == cruncher_index)
                    .count();

                if active_models_for_cruncher_count >= max_models_per_cruncher.into() {
                    return Err(ErrorCode::CruncherAlreadyHasMaxModels.into());
                }

                let active_model = ActiveModel {
                    model_key: *model_key,
                    desired_state: DesiredState::from_str(&desired_state).unwrap() as u8,
                    _padding1: 0,
                    cruncher_index: cruncher_index,
                    _padding2: 0,
                };
                let next_index = self.next_model_index;
                require!(
                    next_index < self.models.len() as u16,
                    ErrorCode::ActiveModelsOverflow
                );
                self.models[next_index as usize] = active_model;
                self.next_model_index += 1;
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use anchor_lang::prelude::Pubkey;

    const DEFAULT_CRUNCHER_INDEX: u16 = 10;

    fn create_active_model() -> ActiveModel {
        ActiveModel {
            model_key: Pubkey::new_unique(),
            cruncher_index: DEFAULT_CRUNCHER_INDEX,
            desired_state: DesiredState::STOP as u8,
            _padding1: 0,
            _padding2: 0,
        }
    }

    fn create_crunch_models() -> CrunchModelsZeroCopy {
        let mut models = CrunchModelsZeroCopy {
            crunch_id: Pubkey::default(),
            next_model_index: 1,
            models: [ActiveModel::default(); MAX_ACTIVE_MODELS],
        };
        models.models[0] = create_active_model();
        models
    }

    #[test]
    pub fn test_upsert() {
        let mut crunch_models = create_crunch_models();

        let desired_state_start = "START";
        let model_key = Pubkey::new_unique();
        let cruncher_index = 11;
        assert_eq!(crunch_models.next_model_index, 1);
        let result =
            crunch_models.upsert_desired_state(cruncher_index, desired_state_start, &model_key, 2);
        assert!(result.is_ok());

        // New model should have been added
        assert_eq!(crunch_models.next_model_index, 2);

        let active_model_maybe = crunch_models.models[..crunch_models.next_model_index as usize]
            .iter()
            .find(|m| m.model_key == model_key && m.cruncher_index == cruncher_index);

        assert!(active_model_maybe.is_some());

        let active_model = active_model_maybe.unwrap();
        assert_eq!(active_model.desired_state, DesiredState::START as u8);

        let desired_state_stop = "STOP";
        let result =
            crunch_models.upsert_desired_state(cruncher_index, desired_state_stop, &model_key, 2);
        assert!(result.is_ok());

        assert_eq!(crunch_models.next_model_index, 2);
        assert_eq!(
            crunch_models
                .models
                .iter()
                .filter(|m| m.model_key != Pubkey::default())
                .count(),
            2
        );

        let active_model_maybe = crunch_models.models[..crunch_models.next_model_index as usize]
            .iter()
            .find(|m| m.model_key == model_key && m.cruncher_index == cruncher_index);
        let active_model = active_model_maybe.unwrap();
        assert_eq!(active_model.desired_state, DesiredState::STOP as u8);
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
