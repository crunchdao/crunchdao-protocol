use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, TokenAccount};

use crate::constants::{CRUNCH_AUTHORITY_SEED, CONFIG_SEED};
use crate::events::CrunchStarted;
use crate::state::Crunch;
use crate::{CoordinatorConfig, CrunchState};

#[error_code]
pub enum ErrorCode {
    #[msg("Only Crunch Authority can start a crunch")]
    OnlyAdminCanStartTheCrunch,
    #[msg("Crunch is not in the created state")]
    InvalidCrunchState,
    #[msg("Reward vault has insuccient funds")]
    RewardVaultInsufficientFunds,
}


#[derive(Accounts)]
pub struct StartCrunch<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(mut)]
    pub crunch: Account<'info, Crunch>,

    //account to check the balance in the reward vault
    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
    #[account( mut, token::mint = usdc_mint, token::authority = reward_vault_authority)]
    pub reward_vault: Account<'info, TokenAccount>,
    
    /// CHECK: This AccountInfo is safe because it's a checked PDA
    #[account(seeds = [CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.key().as_ref()], bump = crunch.reward_vault_authority_bump)]
    pub reward_vault_authority: AccountInfo<'info>,

    /// CHECK: This is the USDC mint
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,
    
    pub system_program: Program<'info, System>
}

pub fn start_crunch(ctx: Context<StartCrunch>) -> Result<()> {

    let crunch = &mut ctx.accounts.crunch;
    if crunch.state != CrunchState::Created {
        return Err(ErrorCode::InvalidCrunchState.into());
    }
    
    let total_margins = crunch.calculate_total_margins(&ctx.accounts.config);
    let reward_vault = &ctx.accounts.reward_vault;
    if reward_vault.amount < total_margins as u64 {
        return Err(ErrorCode::RewardVaultInsufficientFunds.into());
    }

    if ctx.accounts.signer.key() != crunch.owner {
        return Err(ErrorCode::OnlyAdminCanStartTheCrunch.into());
    }
    
    crunch.state = CrunchState::Started;

    emit!(CrunchStarted {
        crunch_pubkey: crunch.key()
    });

    Ok(())
}