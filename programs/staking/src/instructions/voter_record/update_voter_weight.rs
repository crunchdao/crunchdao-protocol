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
    VOTER_RECORD_SEED,
    STREAMFLOW_VESTING_CONTRACT_SEED
};

use crate::utils::streamflow::{STREAM_METADATA_LEN, StreamMetadataRaw};
use crate::state::StreamflowVestingContractMetadata;

use crate::utils::voter_weight::compute_voter_weight;
use crate::errors::ErrorCode;

pub const STREAM_PROGRAM_ID: Pubkey = pubkey!("HqDGZjaVRXJ9MGRQEw7qDc2rAr6iH1n1kAQdCZaCMfMZ");


#[derive(Accounts)]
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
    
    pub mapping: Option<Account<'info, StreamflowVestingContractMetadata>>,

    /// CHECK: validated against Streamflow program ownership and mapping address
    #[account(
        owner = STREAM_PROGRAM_ID,
    )]
    pub stream_account: Option<AccountInfo<'info>>,

    #[account(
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
    
    let stream_account_opt = &ctx.accounts.stream_account;
    if stream_account_opt.is_none() {
        voter_record.weight_action = Some(action);
        voter_record.voter_weight = compute_voter_weight(
            &staking_positions.positions,
            MAX_VOTER_WEIGHT,
        )? + 10; // default stream weight if no stream provided, this is just to test that you get there for now
        voter_record.voter_weight_expiry = Some(Clock::get()?.slot);
        return Ok(());
    }
    
    let stream_account = stream_account_opt.as_ref().unwrap();
    let mapping = ctx
        .accounts
        .mapping
        .as_ref()
        .ok_or_else(|| error!(ErrorCode::StreamMappingRequired))?;

    let (expected_mapping, _) = Pubkey::find_program_address(
        &[
            STREAMFLOW_VESTING_CONTRACT_SEED.as_bytes(),
            ctx.accounts.signer.key.as_ref(),
        ],
        ctx.program_id,
    );

    require!(mapping.key() == expected_mapping, ErrorCode::StreamAddressMismatch);
    require!(stream_account.key() == mapping.streamflow_metadata, ErrorCode::StreamAddressMismatch);
    require!(mapping.wallet == ctx.accounts.signer.key(), ErrorCode::StreamAddressMismatch);

    require!(stream_account.data_len() >= STREAM_METADATA_LEN, ErrorCode::InvalidStreamDataSize);
    let stream_account_data = stream_account
        .try_borrow_data()
        .map_err(|_| error!(ErrorCode::BorrowFailed))?;

    let metadata = StreamMetadataRaw::unpack(&stream_account_data)
        .map_err(|_| error!(ErrorCode::InvalidStreamData))?;

    msg!(
        "Stream {} last withdrawn at {}",
        metadata.stream_name,
        metadata.last_withdrawn_at
    );

    let stream_weight = metadata.amount_per_period;

    voter_record.weight_action = Some(action);
    voter_record.voter_weight = compute_voter_weight(
        &staking_positions.positions,
        MAX_VOTER_WEIGHT,
    )? + stream_weight;
    voter_record.voter_weight_expiry = Some(Clock::get()?.slot);

    Ok(())
}
