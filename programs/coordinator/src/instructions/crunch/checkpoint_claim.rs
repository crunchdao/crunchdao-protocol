

use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::{CHECKPOINT_CLAIM_RECORD_SEED, CHECKPOINT_SEED, CONFIG_SEED, CRUNCHER_SEED, CRUNCH_AUTHORITY_SEED, CRUNCH_SEED};
use crate::state::{ Checkpoint, CheckpointClaimRecord, CheckpointStatus, CoordinatorConfig, Crunch, Cruncher};

use crate::errors::ErrorCode;

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct CheckpointClaim<'info> {

    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()], 
        bump = crunch.bump,
        has_one = reward_vault)]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [CRUNCHER_SEED.as_bytes(), signer.key().as_ref()],
        bump = cruncher.bump,
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account( 
        mut,
        seeds = [CHECKPOINT_SEED.as_bytes(), crunch.key().as_ref(), &(checkpoint_claim_record.checkpoint_index + 1).to_le_bytes()],
        bump = checkpoint.bump)]
    pub checkpoint: Account<'info, Checkpoint>,

    #[account(
        mut,
        seeds = [CHECKPOINT_CLAIM_RECORD_SEED.as_bytes(), crunch.key().as_ref(), cruncher.key().as_ref()],
        bump = checkpoint_claim_record.bump,
    )]
    pub checkpoint_claim_record: Account<'info, CheckpointClaimRecord>,

    //accounts for transfering the usdc
    #[account( mut, 
        token::mint = usdc_mint, 
        token::authority = cruncher.wallet
    )]
    pub cruncher_wallet_ata: Account<'info, TokenAccount>,

    #[account( mut, token::mint = usdc_mint, token::authority = reward_vault_authority)]
    pub reward_vault: Account<'info, TokenAccount>,

    /// CHECK: This AccountInfo is safe because it's a checked PDA
    #[account(seeds = [CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.key().as_ref()], bump = crunch.reward_vault_authority_bump)]
    pub reward_vault_authority: AccountInfo<'info>,

    /// CHECK: This is the USDC mint
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,
    
    #[account(seeds = [CONFIG_SEED.as_bytes()], bump = config.bump,)]
    pub config: Account<'info, CoordinatorConfig>,
    
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn checkpoint_claim(ctx: Context<CheckpointClaim>) -> Result<()> {
    
    let checkpoint = &mut ctx.accounts.checkpoint;
    let checkpoint_claim_record = &mut ctx.accounts.checkpoint_claim_record;

    let cruncher_index = checkpoint_claim_record.cruncher_index;
    let prizes_to_claim_count = checkpoint.prizes.iter().filter(|p| !p.claimed && p.cruncher_index == cruncher_index as u16).count();

    if prizes_to_claim_count == 0 {
        checkpoint_claim_record.checkpoint_index = checkpoint.index;
        msg!("No prizes to claim for cruncher {}", cruncher_index);
        return Ok(());
    }
    
    require!(prizes_to_claim_count == 1, ErrorCode::OneClaimablePrizePerCheckpointPerCruncher);
    checkpoint_claim_record.checkpoint_index = checkpoint.index;

    // SECURITY VULNERABILITY - HIGH: Panic-Based Error Handling in Prize Claims
    // ATTACK VECTOR: The .unwrap() call can panic if no matching prize is found,
    // despite the earlier count check, potentially due to race conditions or state corruption.
    // REMEDY: Replace .unwrap() with proper error handling:
    // Use .ok_or(ErrorCode::PrizeNotFound)? instead of .unwrap()
    
    let prize_to_claim = checkpoint.prizes.iter_mut().filter(|p| !p.claimed && p.cruncher_index == cruncher_index as u16).next().unwrap();
    
    let amount_to_claim = prize_to_claim.prize;
    let crunch_key = ctx.accounts.crunch.key();
    let seeds = &[
        CRUNCH_AUTHORITY_SEED.as_bytes(),
        crunch_key.as_ref(),
        &[ctx.accounts.crunch.reward_vault_authority_bump],
    ];
    let signer = &[&seeds[..]];
    let decimals = ctx.accounts.usdc_mint.decimals;
    let cpi_program = ctx.accounts.token_program.to_account_info();

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.reward_vault.to_account_info(),
        to: ctx.accounts.cruncher_wallet_ata.to_account_info(),
        authority: ctx.accounts.reward_vault_authority.to_account_info(),
        mint: ctx.accounts.usdc_mint.to_account_info(),
    };

    // SECURITY VULNERABILITY - HIGH: Race Condition Vulnerability  
    // ATTACK VECTOR: The prize is marked as claimed BEFORE the token transfer,
    // creating a window where the state shows claimed but tokens haven't moved.
    // If the transfer fails, the prize remains marked as claimed but no tokens were sent.
    // REMEDY: Move prize_to_claim.claimed = true AFTER successful token transfer.
    
    prize_to_claim.claimed = true;

    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);
    token::transfer_checked(cpi_ctx, amount_to_claim as u64, decimals)?;

    let all_claimed = checkpoint.prizes.iter().all(|p| p.claimed);
    if all_claimed {
        checkpoint.status = CheckpointStatus::FullyClaimed;
    }
    let cruncher_key = ctx.accounts.cruncher.key();
    msg!("Amount claimed: {} by {}", amount_to_claim, cruncher_key);
        
    Ok(())
}
