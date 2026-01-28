use crate::{
    constants::{ANCHOR_DISCRIMINATOR, CRUNCH_MODEL_POOL_SEED, CRUNCH_MODEL_POOL_SHARD_SEED},
    errors::CoordinatorPoolError,
    state::{CrunchModelPool, CrunchModelReward, CrunchModelRewards, CrunchModelShard},
    utils::utils::require_crunch_from_coordinator,
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct CrunchModelAdvance<'info> {
    #[account(mut)]
    pub coordinator: Signer<'info>,

    /// CHECK: Manual deserialization to extract and verify coordinator field
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch_model_pool.bump,
    )]
    pub crunch_model_pool: Account<'info, CrunchModelPool>,

    #[account(
        init,
        payer = coordinator,
        space = ANCHOR_DISCRIMINATOR + CrunchModelRewards::INIT_SPACE,
        seeds = [CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.key().as_ref()],
        bump
    )]
    pub crunch_model_rewards: Account<'info, CrunchModelRewards>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct CruncherModelAdvanceRequest {
    pub model: Pubkey,
    pub model_shard_index: u8,
    pub corr: i64,
    pub mmc: i64, // Changed to i64 to support negative values (poor novelty)
}

#[derive(Debug)]
pub struct ModelReward {
    pub model: Pubkey,
    pub payout: i64,
}

pub fn crunch_model_advance(
    ctx: Context<CrunchModelAdvance>,
    crunch_model_input: Vec<CruncherModelAdvanceRequest>,
) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.coordinator.key())?;

    let crunch_model_pool = &mut ctx.accounts.crunch_model_pool;
    let crunch_model_rewards = &mut ctx.accounts.crunch_model_rewards;

    crunch_model_rewards.bump = ctx.bumps.crunch_model_rewards;
    crunch_model_rewards.epoch = crunch_model_pool.last_updated_epoch;
    crunch_model_rewards.crunch = ctx.accounts.crunch.key();
    crunch_model_rewards.rewards = Vec::new();

    let last_updated_epoch = crunch_model_pool.last_updated_epoch;
    msg!(
        "Crunch model advance for crunch {}, last_updated_epoch: {}, processing {} models",
        ctx.accounts.crunch.key(),
        last_updated_epoch,
        crunch_model_input.len()
    );

    // Cache deserialized shards to avoid redundant deserializations
    let mut shard_cache: std::collections::HashMap<u8, CrunchModelShard> =
        std::collections::HashMap::new();

    let mut total_rewards: i64 = 0;
    for request in crunch_model_input.iter() {
        msg!(
            "Processing model: {}, shard: {}, corr: {}, mmc: {}",
            request.model,
            request.model_shard_index,
            request.corr,
            request.mmc
        );

        // Get or load the shard (only deserialize once per unique shard)
        let shard = if let Some(cached_shard) = shard_cache.get(&request.model_shard_index) {
            cached_shard
        } else {
            // Find and deserialize the shard
            let expected_shard_address = Pubkey::find_program_address(
                &[
                    CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
                    crunch_model_pool.key().as_ref(),
                    &request.model_shard_index.to_le_bytes(),
                ],
                ctx.program_id,
            )
            .0;

            let shard_account = ctx
                .remaining_accounts
                .iter()
                .find(|acc| acc.key() == expected_shard_address)
                .ok_or(CoordinatorPoolError::ShardAccountNotProvided)?;

            let mut shard_data: &[u8] = &shard_account.try_borrow_data()?[8..]; // Skip discriminator
            let deserialized_shard = CrunchModelShard::deserialize(&mut shard_data)
                .map_err(|_| CoordinatorPoolError::FailedToDeserializeShard)?;

            shard_cache.insert(request.model_shard_index, deserialized_shard);
            shard_cache.get(&request.model_shard_index).unwrap()
        };

        // Find the model in the shard
        let model_state = shard
            .models
            .iter()
            .find(|m| m.model == request.model)
            .ok_or(CoordinatorPoolError::ModelNotFoundInShard)?;

        // Calculate reward
        let reward = crunch_model_pool.calculate_model_reward(
            model_state.total_stake,
            request.corr,
            request.mmc,
        )?;

        msg!(
            "Model {} reward calculated: stake={}, payout={}",
            request.model,
            model_state.total_stake,
            reward
        );

        crunch_model_rewards.rewards.push(CrunchModelReward {
            claimed: false,
            reward,
            cruncher_index: model_state.cruncher_index,
        });
        total_rewards = total_rewards.saturating_add(reward);
    }

    // Log summary
    msg!(
        "Crunch model advance complete. Total rewards: {} (across {} models)",
        total_rewards,
        crunch_model_rewards.rewards.len()
    );

    crunch_model_pool.last_updated_epoch = crunch_model_pool.last_updated_epoch.saturating_add(1);
    Ok(())
}
