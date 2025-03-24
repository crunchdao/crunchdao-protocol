use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, TokenAccount};

use crate::constants::{ANCHOR_DISCRIMINATOR, CONFIG_SEED, COORDINATOR_SEED, CRUNCH_AUTHORITY_SEED, CRUNCH_SEED, PAYOUT_CHECKPOINT_SEED};
use crate::events::CrunchStarted;
use crate::state::{CheckpointStatus, Coordinator, CoordinatorState, Crunch, PayoutCheckpoint};
use crate::{CoordinatorConfig, CrunchState};
use crate::errors::ErrorCode;


#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct StartCrunch<'info> {

    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut, 
        seeds = [CRUNCH_SEED.as_bytes(), coordinator.key().as_ref(), crunch_name.as_bytes()], 
        bump = crunch.bump,
        has_one = reward_vault)]
    pub crunch: Account<'info, Crunch>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ ErrorCode::OnlyApprovedCoordinatorsAllowed
    )]
    pub coordinator: Account<'info, Coordinator>,

    //account to check the balance in the reward vault
    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,

    #[account( mut, token::mint = usdc_mint, token::authority = reward_vault_authority)]
    pub reward_vault: Account<'info, TokenAccount>,
    
    #[account(
        init, 
        payer = signer, 
        space = ANCHOR_DISCRIMINATOR + PayoutCheckpoint::INIT_SPACE,
        seeds = [PAYOUT_CHECKPOINT_SEED.as_bytes(), crunch.key().as_ref(), "0".as_bytes()],
        bump,
    )]
    pub checkpoint: Account<'info, PayoutCheckpoint>,
    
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
    require!(crunch.state == CrunchState::Created, ErrorCode::InvalidCrunchStateToStart);

    let coordinator = & ctx.accounts.coordinator;
    require_eq!(coordinator.key(), crunch.owner, ErrorCode::OnlyAdminCanStartTheCrunch);
    
    let total_margins = crunch.calculate_total_margins(&ctx.accounts.config);
    let reward_vault = &ctx.accounts.reward_vault;
    require!(reward_vault.amount >= total_margins as u64, ErrorCode::RewardVaultInsufficientFunds);
    
    crunch.state = CrunchState::Started;

    let checkpoint = &mut ctx.accounts.checkpoint;  
    checkpoint.bump = ctx.bumps.checkpoint;
    checkpoint.owner = coordinator.key();
    checkpoint.crunch = crunch.key();
    checkpoint.index = 0;
    checkpoint.start_timestamp = 0;
    checkpoint.end_timestamp = 0;
    checkpoint.status = CheckpointStatus::Finished;

    emit!(CrunchStarted {
        crunch_pubkey: crunch.key()
    });

    Ok(())
}