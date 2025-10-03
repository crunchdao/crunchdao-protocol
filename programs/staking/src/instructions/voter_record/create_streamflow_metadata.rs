use anchor_lang::prelude::*;

use crate::constants::{
    DISCRIMINATOR, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED, STREAMFLOW_VESTING_CONTRACT_SEED,
};
use crate::errors::ErrorCode;
use crate::state::{StakingAccount, StakingConfig, StreamflowMetadata};

#[derive(Accounts)]
#[instruction(streamflow_owner_wallet: Pubkey, streamflow_metadata_key: Pubkey)]
pub struct CreateStreamflowMetadata<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), streamflow_owner_wallet.as_ref()],
        bump = staking_account.bump,
    )]
    pub staking_account: Account<'info, StakingAccount>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,

    #[account(
      init,
      payer = signer,
      space = DISCRIMINATOR + StreamflowMetadata::INIT_SPACE,
      seeds = [STREAMFLOW_VESTING_CONTRACT_SEED.as_bytes(), staking_account.key().as_ref()],
      bump
    )]
    pub streamflow_metadata: Account<'info, StreamflowMetadata>,

    pub system_program: Program<'info, System>,
}

pub fn create_streamflow_metadata(
    ctx: Context<CreateStreamflowMetadata>,
    streamflow_owner_wallet: Pubkey,
    streamflow_data_key: Pubkey,
) -> Result<()> {
    require!(
        ctx.accounts.signer.key() == ctx.accounts.config.staking_admin_authority,
        ErrorCode::OnlyAdminAllowed
    );
    let streamflow_metadata = &mut ctx.accounts.streamflow_metadata;
    streamflow_metadata.streamflow_owner_wallet = streamflow_owner_wallet;
    streamflow_metadata.streamflow_address = streamflow_data_key;
    streamflow_metadata.bump = ctx.bumps.streamflow_metadata;

    msg!(
        "Created Streamflow metadata account at {}, for wallet {}",
        streamflow_metadata.key(),
        ctx.accounts.staking_account.key(),
    );
    Ok(())
}
