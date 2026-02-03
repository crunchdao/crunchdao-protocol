use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};
use shared::{
    checkpoint::CheckpointClaimRecord, constants::CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT,
    cruncher::Cruncher,
};
use staking::{
    constants::{STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED},
    program::Staking,
    state::{DynamicPositionArray, StakingConfig, TargetWithParameters},
};

use crate::{
    constants::{
        COORDINATOR_POOL_CONFIG, CRUNCH_MODEL_CLAIM_RECORD_SEED, CRUNCH_MODEL_POOL_SEED,
        DEPOSIT_SEED,
    },
    errors::CoordinatorPoolError,
    state::{
        config::CoordinatorPoolConfig, CrunchModelReward, CrunchModelRewards,
        CrunchModelRewardsClaimRecord,
    },
    types::FRAC_64_MULTIPLIER,
};

#[derive(Accounts)]
pub struct ClaimModelRewards<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    /// CHECK: The crunch this pool belongs to
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account()]
    pub cruncher: Account<'info, Cruncher>,

    #[account(
        mut,
        seeds = [CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.key().as_ref(), &model_rewards_claim_record.last_epoch.to_le_bytes()],
        bump = crunch_model_rewards.bump
    )]
    pub crunch_model_rewards: Account<'info, CrunchModelRewards>,

    #[account(
        mut,
        seeds = [CRUNCH_MODEL_CLAIM_RECORD_SEED.as_bytes(), crunch.key().as_ref(), cruncher.key().as_ref()],
        bump,
    )]
    pub model_rewards_claim_record: Account<'info, CrunchModelRewardsClaimRecord>,

    #[account(
        seeds = [CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT.as_bytes(), crunch.key().as_ref(), cruncher.key().as_ref()],
        bump,
        seeds::program = shared::ID
    )]
    pub payout_claim_record: Account<'info, CheckpointClaimRecord>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = slash_custody @ CoordinatorPoolError::InvalidSlashCustodyAccount,)]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        mut,
        associated_token::mint = pool_config.crnch_mint,
        associated_token::authority = pool_config.key(),
    )]
    pub pool_reward_custody: Account<'info, TokenAccount>,

    //slash accounts
    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = staking_config.bump,
        seeds::program = staking_program.key(),
    )]
    pub staking_config: Account<'info, StakingConfig>,

    /// CHECK: Validated as PDA by seeds
    #[account(
        mut,
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), stake_account_owner.key().as_ref()],
        bump,
        seeds::program = staking_program.key()
        ,
    )]
    pub stake_account: AccountInfo<'info>,

    /// CHECK: Will be validated by staking program
    #[account(mut, owner = staking::id())]
    pub stake_positions: AccountLoader<'info, staking::state::PositionData>,

    /// CHECK: Validated by constraint - must match the cruncher wallet from the claim record
    #[account(
        constraint = stake_account_owner.key() == model_rewards_claim_record.cruncher_wallet
            @ CoordinatorPoolError::InvalidStakeAccountOwner
    )]
    pub stake_account_owner: UncheckedAccount<'info>,

    /// CHECK: Validated as PDA by staking program
    #[account(
        mut,
        seeds = [staking::constants::DEPOSIT_AUTHORITY_SEED.as_bytes(), stake_account.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub deposit_authority: AccountInfo<'info>,

    /// CHECK: Validated as TokenAccount by staking program
    #[account(
        mut,
        seeds = [DEPOSIT_SEED.as_bytes(), stake_account_owner.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub deposit_custody: UncheckedAccount<'info>,

    #[account(
        mut,
        token::mint = pool_config.crnch_mint,
    )]
    pub slash_custody: Account<'info, TokenAccount>,

    pub staking_program: Program<'info, Staking>,
    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
}

pub fn claim_model_rewards(ctx: Context<ClaimModelRewards>) -> Result<()> {
    let pool_config = &ctx.accounts.pool_config;
    let pool_reward_custody = &ctx.accounts.pool_reward_custody;
    let epoch_emission_custody = &ctx.accounts.deposit_custody;
    let token_program = &ctx.accounts.token_program;
    let crunch_model_rewards = &mut ctx.accounts.crunch_model_rewards;
    let payout_claim_record = &ctx.accounts.payout_claim_record;
    let crunch = &ctx.accounts.crunch;

    require!(
        *crunch.owner == shared::ID,
        CoordinatorPoolError::InvalidAccountOwner
    );

    require_eq!(
        crunch_model_rewards.crunch,
        crunch.key(),
        CoordinatorPoolError::InvalidCrunchRewards
    );

    let epoch_claim_record = &mut ctx.accounts.model_rewards_claim_record;
    let epoch_to_claim = epoch_claim_record.last_epoch;
    msg!("Claiming rewards for epoch: {}", epoch_to_claim);

    for model_reward in crunch_model_rewards.rewards.iter_mut().filter(|reward| {
        !reward.claimed && reward.cruncher_index == payout_claim_record.cruncher_index
    }) {
        let target = TargetWithParameters::CrunchModel {
            model: model_reward.model,
            crunch: crunch.key(),
        };
        msg!(
            "Processing model: {}, reward_fraction: {}, cruncher_index: {}",
            model_reward.model,
            model_reward.reward_fraction,
            model_reward.cruncher_index
        );
        if model_reward.reward_fraction > 0 {
            let stake_positions = &DynamicPositionArray::load(&ctx.accounts.stake_positions)?;
            let active_stake = stake_positions.get_target_active_total(&target, epoch_to_claim)?;
            msg!(
                "Active stake for model {} at epoch {}: {}",
                model_reward.model,
                epoch_to_claim,
                active_stake
            );
            if active_stake > 0 {
                let payout: u64 = u64::try_from(
                    (active_stake as u128)
                        .checked_mul(model_reward.reward_fraction as u128)
                        .ok_or(CoordinatorPoolError::GenericOverflow)?
                        .checked_div(FRAC_64_MULTIPLIER as u128)
                        .ok_or(CoordinatorPoolError::GenericOverflow)?,
                )
                .map_err(|_| CoordinatorPoolError::GenericOverflow)?;
                msg!("Calculated payout: {}", payout);

                if payout > 0 {
                    transfer_model_reward(
                        payout,
                        pool_reward_custody.to_account_info(),
                        epoch_emission_custody.to_account_info(),
                        pool_config.to_account_info(),
                        token_program.to_account_info(),
                        ctx.bumps.pool_config,
                    )?;
                }
            }
        } else {
            let deposit_authority = &ctx.accounts.deposit_authority;
            let deposit_custody = &ctx.accounts.deposit_custody;
            let staking_config = &ctx.accounts.staking_config;
            let stake_account = &ctx.accounts.stake_account;
            let stake_positions = &ctx.accounts.stake_positions;
            let slash_custody = &ctx.accounts.slash_custody;
            let staking_program = &ctx.accounts.staking_program;
            slash_model_reward(
                &target,
                &model_reward,
                deposit_authority.to_account_info(),
                deposit_custody.to_account_info(),
                pool_config.to_account_info(),
                staking_config.to_account_info(),
                stake_account.to_account_info(),
                stake_positions.to_account_info(),
                slash_custody.to_account_info(),
                token_program.to_account_info(),
                staking_program.to_account_info(),
                ctx.bumps.pool_config,
            )?;
        }
        model_reward.claimed = true;
    }

    let new_epoch = epoch_to_claim.saturating_add(1);
    msg!(
        "Advancing claim record from epoch {} to {}",
        epoch_to_claim,
        new_epoch
    );
    epoch_claim_record.last_epoch = new_epoch;

    Ok(())
}

fn transfer_model_reward<'info>(
    amount: u64,
    pool_reward_custody: AccountInfo<'info>,
    epoch_emission_custody: AccountInfo<'info>,
    authority: AccountInfo<'info>,
    token_program: AccountInfo<'info>,
    bumps_pool_config: u8,
) -> Result<()> {
    // transfer cruncher emissions rewards from pool_reward_custody to epoch_emission_custody
    let cpi_accounts = anchor_spl::token::Transfer {
        from: pool_reward_custody,
        to: epoch_emission_custody,
        authority: authority,
    };
    let signer_seeds: &[&[&[u8]]] = &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[bumps_pool_config]]];

    let transfer_ctx = CpiContext::new(token_program, cpi_accounts).with_signer(signer_seeds);

    anchor_spl::token::transfer(transfer_ctx, amount)?;

    Ok(())
}

pub fn slash_model_reward<'info>(
    target: &TargetWithParameters,
    crunch_model_reward: &CrunchModelReward,
    deposit_authority: AccountInfo<'info>,
    deposit_custody: AccountInfo<'info>,
    pool_authority: AccountInfo<'info>,
    staking_config: AccountInfo<'info>,
    stake_account: AccountInfo<'info>,
    stake_positions: AccountInfo<'info>,
    slash_custody: AccountInfo<'info>,
    token_program: AccountInfo<'info>,
    staking_program: AccountInfo<'info>,
    bumps_pool_config: u8,
) -> Result<()> {
    let cpi_accounts = staking::cpi::accounts::SlashAccount {
        deposit_authority: deposit_authority,
        deposit_custody: deposit_custody,
        pool_authority: pool_authority,
        config: staking_config,
        stake_account: stake_account,
        stake_positions: stake_positions,
        slash_custody: slash_custody,
        token_program: token_program,
    };

    let signer_seeds: &[&[&[u8]]] = &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[bumps_pool_config]]];

    let cpi_ctx = CpiContext::new(staking_program, cpi_accounts).with_signer(signer_seeds);

    let target_with_parameters = target.clone();

    // Convert from FRAC_64 (1_000_000_000) to slash_ratio format (1_000_000)
    // by dividing by 1000 to scale from 9 decimals to 6 decimals
    let slash_fraction: u64 = (crunch_model_reward.reward_fraction.abs() / 1000)
        .try_into()
        .map_err(|_| CoordinatorPoolError::GenericOverflow)?;
    let (_locked_slashed, _preunlocking_slashed) =
        staking::cpi::slash_account(cpi_ctx, target_with_parameters, slash_fraction)?.get();

    Ok(())
}
