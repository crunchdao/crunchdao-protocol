use anchor_lang::prelude::*;

use crate::constants::{DISCRIMINATOR, STREAMFLOW_VESTING_CONTRACT_SEED};
use crate::state::StreamflowVestingContractMetadata;

#[derive(Accounts)]
#[instruction(streamflow_metadata_key: Pubkey)]
pub struct CreateStreamflowMetadata<'info> {
    #[account(mut)]
    pub wallet: Signer<'info>,

    #[account(
      init,
      payer = wallet,
      space = DISCRIMINATOR + StreamflowVestingContractMetadata::INIT_SPACE,
      seeds = [STREAMFLOW_VESTING_CONTRACT_SEED.as_bytes(), wallet.key().as_ref()],
      bump
    )]
    pub streamflow_metadata: Account<'info, StreamflowVestingContractMetadata>,

    pub system_program: Program<'info, System>,
}

pub fn create_streamflow_metadata(
    ctx: Context<CreateStreamflowMetadata>,
    streamflow_metadata_key: Pubkey,
) -> Result<()> {
    let streamflow_metadata = &mut ctx.accounts.streamflow_metadata;
    streamflow_metadata.wallet = ctx.accounts.wallet.key();
    streamflow_metadata.streamflow_metadata = streamflow_metadata_key;
    streamflow_metadata.bump = ctx.bumps.streamflow_metadata;

    msg!(
        "Created Streamflow metadata account at {}, for wallet {}",
        streamflow_metadata.key(),
        ctx.accounts.wallet.key(),
    );
    Ok(())
}
