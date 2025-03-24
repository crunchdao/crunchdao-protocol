use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::{CONFIG_SEED, COORDINATOR_SEED, CRUNCH_AUTHORITY_SEED, CRUNCH_SEED, MODEL_SEED, PAYOUT_CHECKPOINT_SEED};
use crate::errors::ErrorCode;
use crate::state::{
    CheckpointStatus, Coordinator, CoordinatorConfig, CoordinatorState, Crunch, Cruncher, Model, PayoutCheckpoint
};

#[derive(Accounts)]
#[instruction(crunch_name: String, model_id: String, checkpoint_id: String, price_index: u16)]
pub struct PayoutCheckpointTransfer<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut, 
        seeds = [CRUNCH_SEED.as_bytes(), coordinator.key().as_ref(), crunch_name.as_bytes()], 
        bump = crunch.bump,
        has_one = reward_vault)]
    pub crunch: Account<'info, Crunch>,

    // require!(model.owner == cruncher.key(), ErrorCode::InvalidModelOwner); ,not sure why this is equivalent to the following
    #[account(
        constraint = cruncher.wallet == cruncher_wallet_ata.owner @ ErrorCode::InvalidWalletOwner,
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(mut, 
        seeds = [PAYOUT_CHECKPOINT_SEED.as_bytes(), crunch.key().as_ref(), checkpoint_id.as_bytes()],
        bump = checkpoint.bump,
        has_one = crunch,
        constraint = (checkpoint.status == CheckpointStatus::Initialized || checkpoint.status == CheckpointStatus::Running ) @ ErrorCode::InvalidCheckpointStatus,
        constraint = price_index < checkpoint.prizes.len() as u16 @ ErrorCode::InvalidPriceIndex
    )]
    pub checkpoint: Account<'info, PayoutCheckpoint>,

    #[account(
        mut,
        seeds = [MODEL_SEED.as_bytes(), cruncher.key().as_ref(), model_id.as_bytes()],
        bump = model.bump,
    )]
    pub model: Account<'info, Model>,

    #[account()]
    /// CHECK: This AccountInfo is safe, is not read
    pub cruncher_wallet: AccountInfo<'info>,

    //accounts for transfering the usdc
    #[account( mut, 
        token::mint = usdc_mint, 
        token::authority = cruncher_wallet
    )]
    pub cruncher_wallet_ata: Account<'info, TokenAccount>,

    #[account( mut, token::mint = usdc_mint, token::authority = reward_vault_authority)]
    pub reward_vault: Account<'info, TokenAccount>,

    /// CHECK: This AccountInfo is safe because it's a checked PDA
    #[account(seeds = [CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.key().as_ref()], bump = crunch.reward_vault_authority_bump)]
    pub reward_vault_authority: AccountInfo<'info>,

    #[account(seeds = [CONFIG_SEED.as_bytes()], bump = config.bump,)]
    pub config: Account<'info, CoordinatorConfig>,

    /// CHECK: This is the USDC mint
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
}

pub fn payout_checkpoint_transfer(
    ctx: Context<PayoutCheckpointTransfer>,
    price_index: u16,
) -> Result<()> {
    let cruncher = &ctx.accounts.cruncher;
    let crunch = &ctx.accounts.crunch;
    let coordinator = &ctx.accounts.coordinator;

    require_eq!(
        crunch.owner,
        coordinator.key(),
        ErrorCode::OnlyCrunchOwnerCanManagePayoutCheckpoint
    );
    require!(coordinator.state == CoordinatorState::Approved, ErrorCode::OnlyApprovedCoordinatorsAllowed);

    let checkpoint = &mut ctx.accounts.checkpoint;
    require_eq!(checkpoint.crunch, crunch.key(), ErrorCode::InvalidCheckpointCrunch);
    
    let prize = &mut checkpoint.prizes[price_index as usize];
    require!(!prize.processed, ErrorCode::PrizeAlreadyProcessed);

    //price.player is the model
    //price.external_id is the model id
    let model = &ctx.accounts.model;
    require!(prize.model == model.key(), ErrorCode::InvalidModelId);

    let cruncher_wallet_ata = &ctx.accounts.cruncher_wallet_ata;
   
    //check that the cruncher owns the token account
    require!(
        cruncher_wallet_ata.owner == cruncher.wallet,
        ErrorCode::InvalidWalletOwner
    );

    if checkpoint.status == CheckpointStatus::Initialized {
        checkpoint.status = CheckpointStatus::Running;
    }

    let crunch_key = crunch.key();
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

    let amount = checkpoint.prizes[price_index as usize].prize;
    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);
    token::transfer_checked(cpi_ctx, amount as u64, decimals)?;

    let prize = &mut checkpoint.prizes[price_index as usize];
    prize.processed = true;

    let count_to_process = checkpoint
        .prizes
        .iter()
        .filter(|prize| !prize.processed)
        .count();
    if count_to_process == 0 {
        checkpoint.status = CheckpointStatus::Finished;
    }

    msg!("Transferred {} USDC to cruncher {}", amount, cruncher.key());

    Ok(())
}
