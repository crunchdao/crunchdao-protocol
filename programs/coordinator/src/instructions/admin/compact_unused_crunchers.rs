use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, CRUNCH_MODELS_SEED, CRUNCH_SEED};
use crate::errors::ErrorCode;
use crate::state::{CoordinatorConfig, Crunch, CrunchModels};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct CompactUnusedCrunchers<'info> {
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
        mut,
        seeds = [CRUNCH_MODELS_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_models.bump,
    )]
    pub crunch_models: Account<'info, CrunchModels>,
}

pub fn compact_unused_crunchers(
    ctx: Context<CompactUnusedCrunchers>,
    _crunch_name: String,
) -> Result<()> {
    let crunch = &mut ctx.accounts.crunch;
    let crunch_models = &mut ctx.accounts.crunch_models;

    remap_crunchers_and_models(&mut crunch.crunchers, &mut crunch_models.models)?;

    Ok(())
}

fn remap_crunchers_and_models(
    crunchers: &mut Vec<Pubkey>,
    models: &mut Vec<crate::state::ActiveModel>,
) -> Result<()> {
    use std::collections::{HashMap, HashSet};

    let used_indices: HashSet<u16> = models.iter().map(|model| model.cruncher_index).collect();

    let mut index_map: HashMap<u16, u16> = HashMap::with_capacity(used_indices.len());
    let mut compacted_crunchers: Vec<Pubkey> = Vec::with_capacity(used_indices.len());

    for (old_index, cruncher) in crunchers.iter().enumerate() {
        let old_index_u16 = old_index as u16;
        if used_indices.contains(&old_index_u16) {
            let new_index = compacted_crunchers.len() as u16;
            index_map.insert(old_index_u16, new_index);
            compacted_crunchers.push(*cruncher);
        }
    }

    *crunchers = compacted_crunchers;

    for model in models.iter_mut() {
        let new_index = index_map
            .get(&model.cruncher_index)
            .ok_or(ErrorCode::CruncherNotRegisteredForCrunch)?;
        model.cruncher_index = *new_index;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::{ActiveModel, DesiredState};

    fn active(cruncher_index: u16) -> ActiveModel {
        ActiveModel {
            model_key: Pubkey::new_unique(),
            desired_state: DesiredState::START,
            cruncher_index,
        }
    }

    #[test]
    fn compact_remaps_indices_and_removes_unused_crunchers() {
        let mut crunchers = vec![
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
        ];

        let mut models = vec![active(0), active(2), active(4)];

        remap_crunchers_and_models(&mut crunchers, &mut models).unwrap();

        assert_eq!(crunchers.len(), 3);
        assert_eq!(
            models.iter().map(|m| m.cruncher_index).collect::<Vec<_>>(),
            vec![0, 1, 2]
        );
    }

    #[test]
    fn compact_handles_empty_models() {
        let mut crunchers = vec![Pubkey::new_unique(), Pubkey::new_unique()];
        let mut models: Vec<ActiveModel> = vec![];

        remap_crunchers_and_models(&mut crunchers, &mut models).unwrap();

        assert!(crunchers.is_empty());
        assert!(models.is_empty());
    }

    #[test]
    fn compact_errors_when_model_index_missing() {
        let mut crunchers = vec![Pubkey::new_unique()];
        let mut models = vec![active(5)];

        let err = remap_crunchers_and_models(&mut crunchers, &mut models).unwrap_err();
        assert_eq!(err, ErrorCode::CruncherNotRegisteredForCrunch.into());
    }
}
