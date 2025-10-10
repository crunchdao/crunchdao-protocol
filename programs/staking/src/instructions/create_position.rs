use crate::constants::*;
use crate::state::*;
use anchor_lang::prelude::*;
use anchor_spl::token::TokenAccount;
/*
#[derive(Accounts)]
#[instruction(target_with_parameters: TargetWithParameters, amount : u64)]
pub struct CreatePosition<'info> {
    // Native payer:
    #[account(mut)]
    pub owner: Signer<'info>,
    // Stake program accounts:
    #[account(mut)]
    pub stake_account_positions: AccountLoader<'info, positions::PositionData>,
    #[account(mut, seeds = [STAKE_ACCOUNT_METADATA_SEED.as_bytes(), stake_account_positions.key().as_ref()], bump = stake_account_metadata.metadata_bump, has_one = owner)]
    pub stake_account_metadata: Account<'info, stake_account::StakeAccountMetadataV2>,
    #[account(
        seeds = [CUSTODY_SEED.as_bytes(), stake_account_positions.key().as_ref()],
        bump = stake_account_metadata.custody_bump,
    )]
    pub stake_account_custody: Account<'info, TokenAccount>,
    #[account(seeds = [STAKING_CONFIG_SEED.as_bytes()], bump = config.bump)]
    pub config: Account<'info, StakingConfig>,
    // Target account :
    #[account(
        mut,
        seeds = [TARGET_SEED.as_bytes(), VOTER_RECORD_SEED.as_bytes()], // TODO: check VOTER_RECORD_SEED?
        bump = target_account.bump)]
    pub target_account: Option<Account<'info, TargetMetadata>>,
    pub pool_authority: Option<Signer<'info>>,
    pub system_program: Program<'info, System>,
}
 */
