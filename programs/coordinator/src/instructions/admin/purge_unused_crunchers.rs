use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, CRUNCH_MODELS_SEED, CRUNCH_SEED};
use crate::errors::ErrorCode;
use crate::state::{CoordinatorConfig, Crunch, CrunchModels};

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
        mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
    )]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [CRUNCH_MODELS_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_models.bump,
    )]
    pub crunch_models: Account<'info, CrunchModels>,
}

pub fn purge_unused_crunchers(
    ctx: Context<PurgeUnusedCrunchers>,
    _crunch_name: String,
) -> Result<()> {
    let crunch = &mut ctx.accounts.crunch;
    let crunch_models = &ctx.accounts.crunch_models;

    purge_crunchers_without_models(&mut crunch.crunchers, &crunch_models.models);

    Ok(())
}

/// Purges crunchers from the end of the list that don't have any associated models.
///
/// This function finds the highest cruncher_index used in the models list and truncates
/// the crunchers vector to only retain crunchers up to and including that index.
/// Any crunchers beyond the highest used index are removed.
///
/// # Arguments
/// * `crunchers` - Mutable reference to the vector of cruncher public keys
/// * `models` - Reference to the vector of active models
pub fn purge_crunchers_without_models(
    crunchers: &mut Vec<Pubkey>,
    models: &[crate::state::ActiveModel],
) {
    let highest_used_index = models
        .iter()
        .map(|model| model.cruncher_index as usize)
        .max();

    // retained len here is highest used index + 1
    // truncate will keep the first retained_len elements and remove the rest
    // it unwraps to 0 if there are no used indices, which we will not hit for birdgame
    // since there are models
    let retained_len = highest_used_index
        .map(|idx| idx.saturating_add(1))
        .unwrap_or(0);

    if retained_len < crunchers.len() {
        crunchers.truncate(retained_len);
    }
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

    #[test]
    fn test_purge_removes_end_entries_without_models() {
        // Create 5 crunchers
        let mut crunchers = vec![
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
        ];

        // Create models only for indices 0, 2
        let models = vec![
            create_active_model(0),
            create_active_model(1),
            create_active_model(2),
        ];

        let expected_len = 3;
        purge_crunchers_without_models(&mut crunchers, &models);

        assert_eq!(
            crunchers.len(),
            expected_len + 1,
            "Should keep only 3 crunchers (indices 0-2) since highest used index is 2"
        );
    }

    #[test]
    fn test_purge_with_gaps_in_model_indices() {
        // Create 10 crunchers
        let mut crunchers = vec![
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
        ];

        // Create models for indices 0, 2, 7 (gaps at 1, 3-6, 8-9)
        let models = vec![
            create_active_model(0),
            create_active_model(2),
            create_active_model(7),
        ];

        let expected_len = 8;
        purge_crunchers_without_models(&mut crunchers, &models);

        assert_eq!(
            crunchers.len(),
            expected_len,
            "Should keep 8 crunchers (indices 0-7) since highest used index is 7"
        );
    }

    #[test]
    fn test_purge_empty_models() {
        // Create 5 crunchers
        let mut crunchers = vec![
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
        ];

        // No models
        let models: Vec<ActiveModel> = vec![];

        purge_crunchers_without_models(&mut crunchers, &models);

        assert_eq!(
            crunchers.len(),
            0,
            "Should remove all crunchers when there are no models"
        );
    }
}
