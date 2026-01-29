use crate::{
    constants::{ANCHOR_DISCRIMINATOR, CRUNCH_MODEL_POOL_SEED, CRUNCH_MODEL_POOL_SHARD_SEED},
    errors::CoordinatorPoolError,
    state::{
        get_shard_index, CrunchModelPool, CrunchModelReward, CrunchModelRewards, CrunchModelShard,
    },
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
        seeds = [CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.key().as_ref(), &(crunch_model_pool.last_updated_epoch + 1).to_le_bytes()],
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

    // Group requests by shard index for sequential processing
    let mut requests_by_shard: std::collections::BTreeMap<u8, Vec<&CruncherModelAdvanceRequest>> =
        std::collections::BTreeMap::new();

    for request in crunch_model_input.iter() {
        requests_by_shard
            .entry(request.model_shard_index)
            .or_insert_with(Vec::new)
            .push(request);
    }

    let mut total_rewards: i64 = 0;
    let mut total_delta_stake_change: i64 = 0;

    // Calculate total number of shards that exist (based on num_models)
    if crunch_model_pool.num_models > 0 {
        let max_shard_index = get_shard_index(crunch_model_pool.num_models - 1);

        msg!(
            "Processing {} total shards (0 to {}), {} have performance data",
            max_shard_index + 1,
            max_shard_index,
            requests_by_shard.len()
        );

        // Process ALL shards sequentially to ensure all delta_stake is advanced
        for shard_index in 0..=max_shard_index {
            let requests_opt = requests_by_shard.get(&shard_index);

            msg!(
                "Processing shard {}, {} models with performance data",
                shard_index,
                requests_opt.map(|r| r.len()).unwrap_or(0)
            );

            // Find the shard account
            let expected_shard_address = Pubkey::find_program_address(
                &[
                    CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
                    crunch_model_pool.key().as_ref(),
                    &shard_index.to_le_bytes(),
                ],
                ctx.program_id,
            )
            .0;

            let shard_account = ctx
                .remaining_accounts
                .iter()
                .find(|acc| acc.key() == expected_shard_address)
                .ok_or(CoordinatorPoolError::ShardAccountNotProvided)?;

            // Deserialize the shard (mutable)
            let mut shard_data: &[u8] = &shard_account.try_borrow_data()?[8..]; // Skip discriminator
            let mut shard = CrunchModelShard::deserialize(&mut shard_data)
                .map_err(|_| CoordinatorPoolError::FailedToDeserializeShard)?;

            // Process models with performance data (if any)
            if let Some(requests) = requests_opt {
                for request in requests.iter() {
                    msg!(
                        "Processing model: {}, corr: {}, mmc: {}",
                        request.model,
                        request.corr,
                        request.mmc
                    );

                    // Find the model in the shard
                    let model_state = shard
                        .models
                        .iter_mut()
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

                    if reward > 0 {
                        crunch_model_rewards.rewards.push(CrunchModelReward {
                            claimed: false,
                            reward,
                            cruncher_index: model_state.cruncher_index,
                        });
                        total_rewards = total_rewards.saturating_add(reward);
                    } else {
                        model_state.delta_stake = model_state.delta_stake
                    }
                }
            }

            // Track delta stake changes before advancing
            let shard_delta_before: i64 = shard.models.iter().map(|m| m.delta_stake).sum();

            // Advance delegations for this shard
            shard.advance_delta_delegation()?;

            msg!(
                "Shard {} delegations advanced, delta_stake was: {}",
                shard_index,
                shard_delta_before
            );

            // Accumulate total delta stake change
            total_delta_stake_change = total_delta_stake_change.saturating_add(shard_delta_before);

            // Serialize the updated shard back to the account
            let mut shard_account_data = shard_account.try_borrow_mut_data()?;
            let mut writer = &mut shard_account_data[8..]; // Skip discriminator
            shard
                .serialize(&mut writer)
                .map_err(|_| CoordinatorPoolError::FailedToSerializeShard)?;

            // Shard is dropped here, memory is freed
        }
    } else {
        msg!("No models in pool, skipping shard processing");
    }

    // Update pool's total delegated stake
    crunch_model_pool.advance_delta_delegation()?;

    // Log summary
    msg!(
        "Crunch model advance complete. Total rewards: {} (across {} models), total delta stake {}, new total_stake: {}",
        total_rewards,
        crunch_model_rewards.rewards.len(),
        total_delta_stake_change,
        crunch_model_pool.total_stake
    );

    crunch_model_pool.last_updated_epoch = crunch_model_pool.last_updated_epoch.saturating_add(1);
    Ok(())
}
