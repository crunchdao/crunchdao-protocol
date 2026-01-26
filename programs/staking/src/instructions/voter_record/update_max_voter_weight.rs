use anchor_lang::prelude::*;
use shared::constants::ANCHOR_DISCRIMINATOR_CONSTANT;

use crate::state::{max_voter_weight_record, StakingConfig};

use crate::constants::{MAX_VOTER_RECORD_SEED, STAKING_CONFIG_SEED};

pub const MAX_VOTER_WEIGHT: u64 = 10_000_000_000_000_000; // 10 Billion with 6 decimals

//Not 100% sure we need this, I think it depends on the tokonomics of the token, I need to better understand this

#[derive(Accounts)]
pub struct UpdateMaxVoterWeight<'info> {
    // Native payer:
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(init,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR_CONSTANT + max_voter_weight_record::MaxVoterWeightRecord::INIT_SPACE ,
        seeds = [MAX_VOTER_RECORD_SEED.as_bytes()], bump)]
    pub max_voter_record: Account<'info, max_voter_weight_record::MaxVoterWeightRecord>,

    #[account(
        mut,
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,
    pub system_program: Program<'info, System>,
}

pub fn update_max_voter_weight(ctx: Context<UpdateMaxVoterWeight>) -> Result<()> {
    let config = &ctx.accounts.config;
    let max_voter_record = &mut ctx.accounts.max_voter_record;

    max_voter_record.realm = config.crnch_governance_realm;
    max_voter_record.governing_token_mint = config.crnch_mint;
    max_voter_record.max_voter_weight = MAX_VOTER_WEIGHT;
    max_voter_record.max_voter_weight_expiry = None; // never expires
    Ok(())
}
