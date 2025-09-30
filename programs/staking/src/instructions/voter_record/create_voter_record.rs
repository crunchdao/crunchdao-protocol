use anchor_lang::prelude::*;

use crate::constants::{
    STAKING_POSITIONS_SEED,
    VOTER_RECORD_SEED,
    STAKING_CONFIG_SEED,
    STAKING_ACCOUNT_SEED
};
use crate::state::{
    StakingPositions,
    StakingConfig,
    VoterWeightRecord,
    StakingAccount
};

#[derive(Accounts)]
pub struct CreateVoterRecord<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        mut,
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
        init,
        payer = signer,
        space = VoterWeightRecord::INIT_SPACE,
        seeds = [VOTER_RECORD_SEED.as_bytes(), staking_positions.key().as_ref()],
        bump)]
    pub voter_record: Box<Account<'info, VoterWeightRecord>>,

    #[account(
        mut, 
        seeds = [STAKING_CONFIG_SEED.as_bytes()], 
        bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,

    pub system_program: Program<'info, System>,
}

pub fn create_voter_record(ctx: Context<CreateVoterRecord>) -> Result<()> {
    let config = &ctx.accounts.config;
    let voter_record = &mut ctx.accounts.voter_record;
    let staking_account = &mut ctx.accounts.staking_account;

    staking_account.voter_bump = ctx.bumps.voter_record;
    voter_record.initialize(config, &staking_account.user_key);

    Ok(())
}
