use anchor_lang::prelude::*;

use crate::constants::{
    CONFIG_SEED, CRUNCH_MODELS_SEED, CRUNCH_REGISTRATION_STATE_SEED, CRUNCH_SEED,
};
use crate::errors::ErrorCode;
use crate::state::{CoordinatorConfig, Crunch, CrunchModels, CrunchRegistrationState};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct PurgeUnusedCrunchers<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = coordinator_config.bump,
        constraint = coordinator_config.coordinator_admin_authority == signer.key() @ ErrorCode::OnlyAdminAllowed,
    )]
    pub coordinator_config: Account<'info, CoordinatorConfig>,

    #[account(
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
    )]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [CRUNCH_MODELS_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_models.bump,
    )]
    pub crunch_models: Account<'info, CrunchModels>,

    #[account(
        mut,
        seeds = [CRUNCH_REGISTRATION_STATE_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_registration_state.bump,
        constraint = crunch_registration_state.crunch == crunch.key() @ ErrorCode::CruncherNotRegisteredForCrunch
    )]
    pub crunch_registration_state: Account<'info, CrunchRegistrationState>,
}

pub fn purge_unused_crunchers(
    ctx: Context<PurgeUnusedCrunchers>,
    _crunch_name: String,
) -> Result<()> {
    let crunch_models = &ctx.accounts.crunch_models;
    let registration_state = &mut ctx.accounts.crunch_registration_state;

    update_next_index_from_models(registration_state, &crunch_models.models);

    Ok(())
}

/// Updates the `next_index` pointer based on the highest cruncher index used by active models.
///
/// # Arguments
/// * `registration_state` - Mutable reference to the crunch registration state.
/// * `models` - Reference to the vector of active models.
pub fn update_next_index_from_models(
    registration_state: &mut CrunchRegistrationState,
    models: &[crate::state::ActiveModel],
) {
    let next_index = models
        .iter()
        .map(|model| model.cruncher_index)
        .max()
        .map(|idx| idx.saturating_add(1))
        .unwrap_or(0);

    registration_state.next_index = next_index;
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::{ActiveModel, DesiredState};

    fn create_active_model(cruncher_index: u16) -> ActiveModel {
        ActiveModel {
            model_key: Pubkey::default(),
            desired_state: DesiredState::START,
            cruncher_index,
        }
    }

    fn registration_state() -> CrunchRegistrationState {
        CrunchRegistrationState {
            bump: 0,
            crunch: Pubkey::new_unique(),
            next_index: 0,
        }
    }

    #[test]
    fn test_updates_next_index_with_dense_models() {
        let mut registration_state = registration_state();
        let models = vec![
            create_active_model(0),
            create_active_model(1),
            create_active_model(2),
        ];

        update_next_index_from_models(&mut registration_state, &models);

        assert_eq!(
            registration_state.next_index, 3,
            "next_index should advance to the first unused index"
        );
    }

    #[test]
    fn test_updates_next_index_with_gaps() {
        let mut registration_state = registration_state();
        let models = vec![
            create_active_model(0),
            create_active_model(2),
            create_active_model(7),
        ];

        update_next_index_from_models(&mut registration_state, &models);

        assert_eq!(
            registration_state.next_index, 8,
            "next_index should become highest index + 1 even with gaps"
        );
    }

    #[test]
    fn test_updates_next_index_with_empty_models() {
        let mut registration_state = registration_state();
        let models: Vec<ActiveModel> = vec![];

        update_next_index_from_models(&mut registration_state, &models);

        assert_eq!(
            registration_state.next_index, 0,
            "next_index should reset to zero when there are no models"
        );
    }
}
