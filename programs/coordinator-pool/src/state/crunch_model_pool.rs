use crate::errors::CoordinatorPoolError;
use anchor_lang::prelude::*;

pub const MODELS_PER_SHARD: u8 = 200;

#[account]
#[derive(InitSpace)]
pub struct CrunchModelPool {
    pub last_updated_epoch: u64,
    pub crunch: Pubkey,
    pub staking_threshold: u64,
    pub c_fac: u64,
    pub mm_fuc: u64,
    pub num_models: u16,
    pub total_stake: u64,
    pub bump: u8,
}

impl CrunchModelPool {
    pub fn assert_up_to_date(&self, current_epoch: u64) -> Result<()> {
        require_eq!(
            self.last_updated_epoch,
            current_epoch,
            CoordinatorPoolError::OutdatedCrunchModelAccounting
        );
        Ok(())
    }

    pub fn add_model_stake(
        &mut self,
        model_shard: &mut CrunchModelShard,
        model: &Pubkey,
        amount: u64,
        current_epoch: u64,
    ) -> Result<()> {
        self.assert_up_to_date(current_epoch)?;
        self.total_stake = self.total_stake.saturating_add(amount);
        let is_new_model = model_shard.add_model_stake(model, amount)?;
        if is_new_model {
            self.num_models = self.num_models.saturating_add(1);
        }
        Ok(())
    }
}

#[account]
#[derive(InitSpace)]
pub struct CrunchModelShard {
    pub pool: Pubkey,
    pub shard_index: u8,
    #[max_len(MODELS_PER_SHARD)]
    pub models: Vec<CrunchModelDelegationState>,
    pub bump: u8,
}

impl CrunchModelShard {
    pub fn add_model_stake(&mut self, model: &Pubkey, amount: u64) -> Result<bool> {
        let model_option = self.models.iter_mut().find(|m| m.model == *model);
        if let Some(model) = model_option {
            model.delta_stake = model.delta_stake.saturating_add(amount.try_into()?);
            Ok(false)
        } else {
            self.models.push(CrunchModelDelegationState {
                total_stake: 0,
                delta_stake: amount.try_into()?,
                model: *model,
            });
            Ok(true)
        }
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq, InitSpace)]
pub struct CrunchModelDelegationState {
    pub model: Pubkey,
    pub total_stake: u64,
    pub delta_stake: i64,
}

// Helper functions
pub fn get_shard_index(num_models: u16) -> u8 {
    (num_models / MODELS_PER_SHARD as u16) as u8
}

pub fn get_position_in_shard(num_models: u16) -> u8 {
    (num_models % (MODELS_PER_SHARD as u16)) as u8
}
