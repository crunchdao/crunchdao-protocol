use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use crate::utils::clock::get_current_epoch;
use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

#[derive(Accounts)]
#[instruction(coordinator: Pubkey)]
pub struct SlashAccount<'info> {
    /// Pool authority (coordinator pool config PDA) - required to authorize slashing
    pub pool_authority: Signer<'info>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = config.bump,
        has_one = pool_authority @ ErrorCode::InvalidPoolAuthority,
    )]
    pub config: Account<'info, StakingConfig>,

    /// Stake account being slashed
    #[account(
        mut,
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), stake_account.user_key.as_ref()],
        bump = stake_account.bump,
    )]
    pub stake_account: Account<'info, StakingAccount>,

    #[account(
        mut,
        owner = crate::ID,
        address = Pubkey::create_with_seed(
            &stake_account.user_key,
            STAKING_POSITIONS_SEED,
            &crate::ID
        ).unwrap()
    )]
    pub stake_positions: AccountLoader<'info, PositionData>,

    /// Custody account holding staked tokens
    #[account(
        mut,
        seeds = [DEPOSIT_SEED.as_bytes(), stake_account.user_key.as_ref()],
        bump,
    )]
    pub custody: Account<'info, TokenAccount>,

    /// Slash custody - destination for slashed tokens
    #[account(mut)]
    pub slash_custody: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn slash_account(
    ctx: Context<SlashAccount>,
    coordinator: Pubkey,
    slash_ratio: u64,
) -> Result<u64> {
    require!(
        slash_ratio <= 1_000_000,
        ErrorCode::InvalidSlashRatio
    );

    // Get current epoch
    let current_epoch = get_current_epoch()?;

    // Load positions and slash matching ones
    let stake_positions = &mut DynamicPositionArray::load_mut(&ctx.accounts.stake_positions)?;

    let total_slashed = stake_positions.slash_positions(
        current_epoch,
        &coordinator,
        slash_ratio,
        &mut ctx.accounts.stake_account.next_index,
    )?;

    // Transfer slashed tokens from custody to slash_custody
    if total_slashed > 0 {
        let stake_account_user_key = ctx.accounts.stake_account.user_key;
        let signer_seeds: &[&[&[u8]]] = &[&[
            DEPOSIT_SEED.as_bytes(),
            stake_account_user_key.as_ref(),
            &[ctx.bumps.custody],
        ]];

        let cpi_accounts = Transfer {
            from: ctx.accounts.custody.to_account_info(),
            to: ctx.accounts.slash_custody.to_account_info(),
            authority: ctx.accounts.custody.to_account_info(),
        };

        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            cpi_accounts,
            signer_seeds,
        );

        token::transfer(cpi_ctx, total_slashed)?;

        msg!(
            "Transferred {} slashed tokens to slash custody for coordinator {}",
            total_slashed,
            coordinator
        );
    }

    Ok(total_slashed)
}
