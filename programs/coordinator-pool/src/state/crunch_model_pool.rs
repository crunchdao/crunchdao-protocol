use crate::errors::CoordinatorPoolError;
use crate::utils::types::FRAC_64_MULTIPLIER;
use anchor_lang::prelude::*;

pub const MODELS_PER_SHARD: u8 = 200;

#[account]
#[derive(InitSpace)]
pub struct CrunchModelPool {
    pub last_updated_epoch: u64,
    pub crunch: Pubkey,
    pub staking_threshold: u64,
    pub c_fac: u64,
    pub mm_fac: u64,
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

    /// Calculate payout_factor = min(1, staking_threshold / total_staked)
    /// Returns value in FRAC_64 format (0 to FRAC_64_MULTIPLIER)
    pub fn calculate_payout_factor(&self) -> Result<u64> {
        if self.total_stake == 0 {
            return Ok(FRAC_64_MULTIPLIER);
        }

        let payout_factor = (self.staking_threshold as u128)
            .checked_mul(FRAC_64_MULTIPLIER as u128)
            .ok_or(CoordinatorPoolError::GenericOverflow)?
            .checked_div(self.total_stake as u128)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;

        Ok(payout_factor.min(FRAC_64_MULTIPLIER as u128) as u64)
    }

    /// Calculate model reward based on performance metrics
    /// payout = stake * clip(payout_factor * (corr * c_fac + mmc * mm_fac), -0.05, 0.05)
    ///
    /// corr and mmc are signed FRAC_64 values representing -1.0 to 1.0
    /// as -1_000_000_000 to 1_000_000_000
    ///
    /// Returns the payout amount (can be negative for slashing)
    pub fn calculate_model_reward(&self, model_stake: u64, corr: i64, mmc: i64) -> Result<i64> {
        let payout_factor = self.calculate_payout_factor()?;

        // Calculate: corr * c_fac + mmc * mm_fac (using signed arithmetic)
        let corr_signed = corr;
        let mmc_signed = mmc;

        // Calculate: corr * c_fac + mmc * mm_fac (using signed arithmetic)
        let corr_contribution = (corr_signed as i128)
            .checked_mul(self.c_fac as i128)
            .ok_or(CoordinatorPoolError::GenericOverflow)?
            .checked_div(FRAC_64_MULTIPLIER as i128)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;

        let mmc_contribution = (mmc_signed as i128)
            .checked_mul(self.mm_fac as i128)
            .ok_or(CoordinatorPoolError::GenericOverflow)?
            .checked_div(FRAC_64_MULTIPLIER as i128)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;

        let performance_score = corr_contribution
            .checked_add(mmc_contribution)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;

        // Apply payout_factor: performance_score * payout_factor
        let adjusted_score = performance_score
            .checked_mul(payout_factor as i128)
            .ok_or(CoordinatorPoolError::GenericOverflow)?
            .checked_div(FRAC_64_MULTIPLIER as i128)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;

        // Clip to [-0.05, 0.05] in FRAC_64 format
        // -0.05 = -50_000_000, 0.05 = 50_000_000
        const MIN_SCORE: i128 = -50_000_000;
        const MAX_SCORE: i128 = 50_000_000;

        let clipped_score = adjusted_score.max(MIN_SCORE).min(MAX_SCORE);

        // Calculate payout: stake * clipped_score
        let payout = (model_stake as i128)
            .checked_mul(clipped_score)
            .ok_or(CoordinatorPoolError::GenericOverflow)?
            .checked_div(FRAC_64_MULTIPLIER as i128)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;

        payout
            .try_into()
            .map_err(|_| CoordinatorPoolError::GenericOverflow.into())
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
