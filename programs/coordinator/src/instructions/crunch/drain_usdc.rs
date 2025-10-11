use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::{
    state::{Checkpoint, Coordinator, CoordinatorConfig, CoordinatorState, Crunch},
    CrunchState,
};
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct DrainUsdc<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ ErrorCode::OnlyApprovedCoordinatorsAllowed
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,

    #[account( 
        mut,
        token::mint = usdc_mint, 
        token::authority = reward_vault_authority,
    )]
    pub reward_vault: Account<'info, TokenAccount>,
    /// CHECK: This AccountInfo is safe because it's a checked PDA
    #[account(seeds = [CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.key().as_ref()], bump = crunch.reward_vault_authority_bump)]
    pub reward_vault_authority: AccountInfo<'info>,
    /// CHECK: This is the USDC mint
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    #[account(
        mut,
        token::mint = usdc_mint,
        token::authority = signer // TODO: this needs to change to the coordinator wallet
    )]
    pub user_ata: Account<'info, TokenAccount>, // TODO: this needs to change to the coordinator wallet

    #[account(mut, 
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()], 
        bump = crunch.bump, 
        close = signer,
        has_one = coordinator,
        constraint = crunch.state == CrunchState::MarginPaidout @ ErrorCode::CrunchMarginNotPaidout
    )]
    pub crunch: Account<'info, Crunch>,

    #[account( 
        seeds = [CHECKPOINT_SEED.as_bytes(), crunch.key().as_ref(), &crunch.last_checkpoint_index.to_le_bytes()],
        bump = checkpoint.bump
    )]
    pub checkpoint: Account<'info, Checkpoint>,

    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
}

pub fn drain_usdc(ctx: Context<DrainUsdc>) -> Result<()> {
    // Not all rewards might be payed out. Then there should be a way to withdraw all the remaining rewards.
    // This should deposit back into the coodinators wallet
    let crunch = &ctx.accounts.crunch.key();

    let coordinator = &ctx.accounts.coordinator;
    require!(
        coordinator.key() == ctx.accounts.crunch.coordinator,
        ErrorCode::OnlyAdminCanWithdrawUsdcTheCrunch
    );

    let checkpoint_age = Clock::get()?.unix_timestamp - ctx.accounts.checkpoint.timestamp;
    require!(
        checkpoint_age >= ctx.accounts.config.claim_expiry_seconds as i64,
        ErrorCode::CheckpointTooYoung
    );

    let seeds = &[
        CRUNCH_AUTHORITY_SEED.as_bytes(),
        crunch.as_ref(),
        &[ctx.accounts.crunch.reward_vault_authority_bump],
    ];

    let signer = &[&seeds[..]];

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.reward_vault.to_account_info(),
        to: ctx.accounts.user_ata.to_account_info(), // TODO: this needs to change to the coordinator wallet
        authority: ctx.accounts.reward_vault_authority.to_account_info(),
        mint: ctx.accounts.usdc_mint.to_account_info(),
    };

    let cpi_program = ctx.accounts.token_program.to_account_info();

    let decimals = ctx.accounts.usdc_mint.decimals;

    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);

    token::transfer_checked(cpi_ctx, ctx.accounts.reward_vault.amount, decimals)?;

    ctx.accounts.crunch.state = CrunchState::Drained;
    Ok(())
}
