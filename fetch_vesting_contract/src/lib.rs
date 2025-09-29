use anchor_lang::prelude::*;

pub mod state;
pub mod streamflow;

use state::StreamMapping;
use streamflow::{StreamMetadataRaw, STREAM_METADATA_LEN};

pub const STREAM_PROGRAM_ID: Pubkey = pubkey!("HqDGZjaVRXJ9MGRQEw7qDc2rAr6iH1n1kAQdCZaCMfMZ");

#[derive(Accounts)]
pub struct PullStream<'info> {
    pub wallet: Signer<'info>,

    #[account(
        mut,
        seeds = [b"mapping", wallet.key().as_ref()],
        bump = mapping.bump,
        has_one = wallet,
    )]
    pub mapping: Account<'info, StreamMapping>,

    /// CHECK: validated against Streamflow program ownership and mapping address
    #[account(
        owner = STREAM_PROGRAM_ID,
        constraint = stream_account.key() == mapping.stream_metadata @ ErrorCode::StreamAddressMismatch,
        constraint = stream_account.data_len() >= STREAM_METADATA_LEN @ ErrorCode::InvalidStreamDataSize,
    )]
    pub stream_account: AccountInfo<'info>,
}

pub fn pull_stream(ctx: Context<PullStream>) -> Result<()> {
    let stream_data = ctx
        .accounts
        .stream_account
        .try_borrow_data()
        .map_err(|_| error!(ErrorCode::BorrowFailed))?;

    let metadata = StreamMetadataRaw::unpack(&stream_data)
        .map_err(|_| error!(ErrorCode::InvalidStreamData))?;

    ctx.accounts.mapping.last_withdrawn_at = metadata.last_withdrawn_at;

    msg!(
        "Stream {} last withdrawn at {}",
        metadata.stream_name,
        metadata.last_withdrawn_at
    );

    Ok(())
}

#[error_code]
pub enum ErrorCode {
    #[msg("Stream address in the mapping does not match the provided account")]
    StreamAddressMismatch,
    #[msg("Stream metadata account has an unexpected size")]
    InvalidStreamDataSize,
    #[msg("Failed to borrow account data")]
    BorrowFailed,
    #[msg("Stream metadata data is malformed")]
    InvalidStreamData,
}
