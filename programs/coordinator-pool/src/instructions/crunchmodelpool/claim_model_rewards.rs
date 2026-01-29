use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};
use shared::{
    checkpoint::CheckpointClaimRecord,
    constants::{CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, CRUNCHER_SEED_CONSTANT},
    cruncher::Cruncher,
};

use crate::{
    constants::{COORDINATOR_POOL_CONFIG, CRUNCH_MODEL_CLAIM_RECORD_SEED, CRUNCH_MODEL_POOL_SEED},
    errors::CoordinatorPoolError,
    state::{config::CoordinatorPoolConfig, CrunchModelRewards, CrunchModelRewardsClaimRecord},
};

#[derive(Accounts)]
#[instruction(model_shard_index: u8)]
pub struct ClaimModelRewards<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    /// CHECK: The crunch this pool belongs to
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account(
        seeds = [CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.key().as_ref(), &(model_rewards_claim_record.last_epoch + 1).to_le_bytes()],
        bump = crunch_model_rewards.bump
    )]
    pub crunch_model_rewards: Account<'info, CrunchModelRewards>,

    #[account(
        seeds = [CRUNCH_MODEL_CLAIM_RECORD_SEED.as_bytes(), crunch.key().as_ref(), signer.key().as_ref()],
        bump,
    )]
    pub model_rewards_claim_record: Account<'info, CrunchModelRewardsClaimRecord>,

    #[account(
        seeds = [CRUNCHER_SEED_CONSTANT.as_bytes(), signer.key().as_ref()],
        bump,
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account(
        seeds = [CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT.as_bytes(), crunch.key().as_ref(), cruncher.key().as_ref()],
        bump,
    )]
    pub payout_claim_record: Account<'info, CheckpointClaimRecord>,

    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump)]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        mut,
        associated_token::mint = pool_config.crnch_mint,
        associated_token::authority = pool_config.key(),
    )]
    pub pool_reward_custody: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = epoch_emission_custody.mint == pool_config.crnch_mint @ CoordinatorPoolError::InvalidMint,
        constraint = epoch_emission_custody.owner == signer.key() @ CoordinatorPoolError::InvalidCrnchTokenAccountOwner,
    )]
    pub epoch_emission_custody: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn claim_model_rewards(ctx: Context<ClaimModelRewards>) -> Result<i64> {
    let pool_config = &ctx.accounts.pool_config;
    let pool_reward_custody = &ctx.accounts.pool_reward_custody;
    let epoch_emission_custody = &ctx.accounts.epoch_emission_custody;
    let token_program = &ctx.accounts.token_program;
    let crunch_model_rewards = &ctx.accounts.crunch_model_rewards;
    let payout_claim_record = &ctx.accounts.payout_claim_record;

    let epoch_claim_record = &mut ctx.accounts.model_rewards_claim_record;

    let total_reward = crunch_model_rewards
        .rewards
        .iter()
        .filter(|reward| {
            !reward.claimed && reward.cruncher_index == payout_claim_record.cruncher_index
        })
        .map(|reward| reward.reward)
        .sum();

    epoch_claim_record.last_epoch = epoch_claim_record.last_epoch.saturating_add(1);

    if total_reward == 0 {
        return Ok(total_reward);
    }

    if total_reward > 0 {
        // transfer cruncher emissions rewards from pool_reward_custody to epoch_emission_custody
        let cpi_accounts = anchor_spl::token::Transfer {
            from: pool_reward_custody.to_account_info(),
            to: epoch_emission_custody.to_account_info(),
            authority: pool_config.to_account_info(),
        };
        let signer_seeds: &[&[&[u8]]] =
            &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];

        let transfer_ctx = CpiContext::new(token_program.to_account_info(), cpi_accounts)
            .with_signer(signer_seeds);

        let reward_to_transfer: u64 = total_reward.try_into()?;
        anchor_spl::token::transfer(transfer_ctx, reward_to_transfer)?;
    } else {
        //slash the positions
    }
    Ok(total_reward)
}
