use anchor_lang::prelude::*;

use crate::state::{
    StakingConfig,
    voter_weight_record,
    max_voter_weight_record::MAX_VOTER_WEIGHT,
    VoterWeightAction,
    StakingAccount,
    StakingPositions
};
use crate::constants::{
    STAKING_POSITIONS_SEED,
    STAKING_CONFIG_SEED,
    STAKING_ACCOUNT_SEED,
    VOTER_RECORD_SEED
};

use crate::utils::voter_weight::compute_voter_weight;

#[derive(Accounts)]
#[instruction(coordinator: Pubkey, action: voter_weight_record::VoterWeightAction)]
pub struct UpdateVoterWeight<'info> {
    // Native payer:
    pub signer:                   Signer<'info>,
    // Stake program accounts:
    
    #[account(
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), signer.key().as_ref()],
        bump = staking_account.bump,
    )]
    pub staking_account: Account<'info, StakingAccount>,

    #[account(
      seeds = [
        STAKING_POSITIONS_SEED.as_bytes(),
        staking_account.key().as_ref() 
      ],
      bump
    )]
    pub staking_positions: Box<Account<'info, StakingPositions>>,

    #[account(
        mut,
        seeds = [VOTER_RECORD_SEED.as_bytes(), staking_positions.key().as_ref()],
        bump = staking_account.voter_bump)]
    pub voter_record: Account<'info, voter_weight_record::VoterWeightRecord>,
    
    #[account(
        mut, 
        seeds = [STAKING_CONFIG_SEED.as_bytes()], 
        bump = config.bump,
    )]
    pub config:                  Account<'info, StakingConfig>,
}

pub fn update_voter_weight(
        ctx: Context<UpdateVoterWeight>,
        action: VoterWeightAction,
    ) -> Result<()> {
    let staking_positions = &ctx.accounts.staking_positions;
    let voter_record = &mut ctx.accounts.voter_record;

    voter_record.weight_action = Some(action);
    voter_record.voter_weight = compute_voter_weight(
        &staking_positions.positions,
        MAX_VOTER_WEIGHT,
    )?;
    voter_record.voter_weight_expiry = Some(Clock::get()?.slot);

    Ok(())
}