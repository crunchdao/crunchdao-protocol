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

use crate::utils::streamflow::{STREAMFLOW_DATA_LEN, StreamflowDataRaw};
use crate::state::StreamflowMetadata;

use crate::utils::voter_weight::compute_voter_weight;
use crate::errors::ErrorCode;

pub const STREAM_PROGRAM_ID: Pubkey = pubkey!("HqDGZjaVRXJ9MGRQEw7qDc2rAr6iH1n1kAQdCZaCMfMZ");


#[derive(Accounts)]
pub struct UpdateVoterWeight<'info> {
    pub signer:                   Signer<'info>,
    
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
    
    pub streamflow_metadata: Option<Account<'info, StreamflowMetadata>>,

    /// CHECK: validated against Streamflow program ownership and mapping address
    #[account(
        owner = STREAM_PROGRAM_ID,
    )]
    pub streamflow_account: Option<AccountInfo<'info>>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()], 
        bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,


}

pub fn update_voter_weight(
        ctx: Context<UpdateVoterWeight>,
        action: VoterWeightAction,
    ) -> Result<()> {

    let staking_positions = &ctx.accounts.staking_positions;
    let voter_record = &mut ctx.accounts.voter_record;
    
    let streamflow_account_opt = &ctx.accounts.streamflow_account;
    if streamflow_account_opt.is_none() {
        voter_record.weight_action = Some(action);
        voter_record.voter_weight = compute_voter_weight(
            &staking_positions.positions,
            MAX_VOTER_WEIGHT,
        )?;
        voter_record.voter_weight_expiry = Some(Clock::get()?.slot);
        return Ok(());
    }
    
    let streamflow_account = streamflow_account_opt.as_ref().unwrap();
    let streamflow_metadata = ctx
        .accounts
        .streamflow_metadata
        .as_ref()
        .ok_or_else(|| error!(ErrorCode::StreamflowMappingRequired))?;

    let (expected_streamflow_metadata, _) = Pubkey::find_program_address(
        &[
            STREAMFLOW_VESTING_CONTRACT_SEED.as_bytes(),
            ctx.accounts.staking_account.key().as_ref(),
        ],
        ctx.program_id,
    );

    require!(streamflow_metadata.key() == expected_streamflow_metadata, ErrorCode::StreamflowAddressMismatch);
    require!(streamflow_account.key() == streamflow_metadata.streamflow_address, ErrorCode::StreamflowAddressMismatch);
    
    require!(streamflow_account.data_len() >= STREAMFLOW_DATA_LEN, ErrorCode::InvalidStreamDataSize);
    let streamflow_account_data = streamflow_account
        .try_borrow_data()
        .map_err(|_| error!(ErrorCode::BorrowFailed))?;

    let metadata = StreamflowDataRaw::unpack(&streamflow_account_data)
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
