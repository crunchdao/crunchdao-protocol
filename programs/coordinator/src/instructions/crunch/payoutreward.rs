use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::events::{CrunchPaidout, CruncherWalletPaidout};
use crate::state::{Crunch, Leaderboard};
use crate::{CoordinatorConfig, CrunchState};
use crate::constants::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Only Crunch Authority can payout the rewards")]
    OnlyAdminCanPayoutRewards,
    #[msg("Crunch is not in the leaderboard uploaded state")]
    InvalidCrunchState,
    #[msg("Leaderboard entry has already been paid out")]
    AlreadyPaidout,
    #[msg("Invalid Cruncher Wallet")]
    InvalidCruncherWallet,
}

#[derive(Accounts)]
pub struct PayoutReward<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    //account involved in the payout
    #[account(mut)]
    pub crunch: Account<'info, Crunch>,
    #[account(mut)]
    pub leaderboard: Account<'info, Leaderboard>,
    //the destination wallet, the owner of the token account
    #[account(mut)]
    /// CHECK: This AccountInfo is safe, is not used
    pub cruncher_wallet: AccountInfo<'info>,
    #[account(seeds = [CONFIG_SEED.as_bytes()], bump = config.bump,)]
    pub config: Account<'info, CoordinatorConfig>,
    
    //accounts for transfering the usdc
    #[account( mut, token::mint = usdc_mint, token::authority = cruncher_wallet)]
    pub cruncher_wallet_ata: Account<'info, TokenAccount>,
    #[account( mut, token::mint = usdc_mint, token::authority = reward_vault_authority)]
    pub reward_vault: Account<'info, TokenAccount>,
    
    /// CHECK: This AccountInfo is safe because it's a checked PDA
    #[account(seeds = [CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.key().as_ref()], bump = crunch.reward_vault_authority_bump)]
    pub reward_vault_authority: AccountInfo<'info>,
    /// CHECK: This is the USDC mint
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct Payout {
    pub amount: u64,
    pub leaderboard_entry_index: u8,
}

pub fn payout_reward(
    ctx: Context<PayoutReward>,
    leaderboard_entry_index: u8,
) -> Result<()> {
    
    if ctx.accounts.signer.key() != ctx.accounts.crunch.authority {
        return Err(ErrorCode::OnlyAdminCanPayoutRewards.into());
    }

    if ctx.accounts.crunch.state != CrunchState::LeaderboardUploaded {
        return Err(ErrorCode::InvalidCrunchState.into());
    }
    let leaderboard = &mut ctx.accounts.leaderboard;
    let leaderboard_entry = &mut leaderboard.entries[leaderboard_entry_index as usize];
    if leaderboard_entry.paidout {
        return Err(ErrorCode::AlreadyPaidout.into());
    }

    if leaderboard_entry.cruncher != ctx.accounts.cruncher_wallet.key() {
        return Err(ErrorCode::InvalidCruncherWallet.into());
    }

    let crunch_key = &ctx.accounts.crunch.key();
    let seeds = &[
        CRUNCH_AUTHORITY_SEED.as_bytes(), 
        crunch_key.as_ref(), 
        &[ctx.accounts.crunch.reward_vault_authority_bump]];
    let signer = &[&seeds[..]];
    let decimals = ctx.accounts.usdc_mint.decimals;
    let cpi_program = ctx.accounts.token_program.to_account_info();
    
    
    let cpi_accounts = TransferChecked {
        from: ctx.accounts.reward_vault.to_account_info(),
        to: ctx.accounts.cruncher_wallet_ata.to_account_info(), // TODO: this needs to change to the coordinator wallet
        authority: ctx.accounts.reward_vault_authority.to_account_info(),
        mint: ctx.accounts.usdc_mint.to_account_info(),
    };    
    
    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);

    
    let amount = leaderboard_entry.reward;
    token::transfer_checked(cpi_ctx, amount as u64, decimals)?;
    msg!("Transferred {} USDC to {}", amount, leaderboard_entry.cruncher);

    leaderboard_entry.paidout = true;
    ctx.accounts.leaderboard.distributed_rewards += amount as u32;
    
    if ctx.accounts.leaderboard.distributed_rewards >= ctx.accounts.leaderboard.total_rewards {
        ctx.accounts.crunch.state = CrunchState::Distributed;

        emit!(CrunchPaidout {
            crunch_pubkey: ctx.accounts.crunch.key()
        });
    }
    
    emit!(CruncherWalletPaidout {
        cruncher_pubkey: ctx.accounts.cruncher_wallet.key()
    });

    Ok(())
}
