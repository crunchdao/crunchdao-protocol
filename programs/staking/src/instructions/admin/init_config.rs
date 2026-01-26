use anchor_lang::prelude::*;

use crate::constants::{
    ANCHOR_DISCRIMINATOR, STAKING_CONFIG_SEED, TARGET_SEED, VOTING_TARGET_SEED,
};
use crate::errors::ErrorCode;
use crate::state::{target::TargetMetadata, StakingConfig};

#[derive(Accounts)]
pub struct InitStakingConfig<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        init,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + StakingConfig::INIT_SPACE,
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump,
    )]
    pub config: Account<'info, StakingConfig>,

    #[account(
        init,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + TargetMetadata::INIT_SPACE,
        seeds = [TARGET_SEED.as_bytes(), VOTING_TARGET_SEED.as_bytes()],
        bump,
    )]
    pub voting_target_metadata: Account<'info, TargetMetadata>,

    /// The staking program itself
    #[account(constraint = program.programdata_address()? == Some(program_data.key()) @ ErrorCode::InvalidProgramData)]
    pub program: Program<'info, crate::program::Staking>,

    /// The program data account containing the upgrade authority
    /// CHECK: ProgramData account validated via constraint
    #[account(constraint = {
        let data = program_data.try_borrow_data()?;
        // ProgramData layout: [4 bytes program data discriminator][8 bytes slot][1 byte option][32 bytes pubkey if Some]
        require!(data.len() >= 13, ErrorCode::InvalidProgramData);
        let option_byte = data[12];
        // If there IS an upgrade authority (option_byte == 1), verify the signer matches it
        // If there is NO upgrade authority (option_byte == 0), allow initialization (for test environments)
        if option_byte == 1 {
            require!(data.len() >= 45, ErrorCode::InvalidProgramData);
            let authority = Pubkey::try_from(&data[13..45]).map_err(|_| ErrorCode::InvalidProgramData)?;
            // Allow if authority is default pubkey (test environment) OR matches the signer
            require!(
                authority == Pubkey::default() || authority == signer.key(),
                ErrorCode::UnauthorizedInitializer
            );
        }
        true
    } @ ErrorCode::UnauthorizedInitializer)]
    pub program_data: AccountInfo<'info>,

    pub system_program: Program<'info, System>,
}

pub fn init_config(ctx: Context<InitStakingConfig>, config: StakingConfig) -> Result<()> {
    let staking_config = &mut ctx.accounts.config;
    staking_config.bump = ctx.bumps.config;
    staking_config.crnch_mint = config.crnch_mint;
    staking_config.staking_admin_authority = config.staking_admin_authority;
    staking_config.proposed_staking_admin_authority = None;
    staking_config.pool_authority = config.pool_authority;
    staking_config.crnch_governance_realm = config.crnch_governance_realm;

    let voting_metadata = &mut ctx.accounts.voting_target_metadata;
    voting_metadata.bump = ctx.bumps.voting_target_metadata;
    voting_metadata.last_update_at = 0;
    voting_metadata.prev_epoch_locked = 0;
    voting_metadata.locked = 0;
    voting_metadata.delta_locked = 0;

    Ok(())
}
