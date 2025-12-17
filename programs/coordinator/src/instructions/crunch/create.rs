use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};
use coordinator_pool::constants::COORDINATOR_POOL_CONFIG;
use shared::constants::COORDINATOR_CRUNCHES_SEED;

use crate::errors::ErrorCode;
use crate::state::{Coordinator, CoordinatorConfig, Crunch, CrunchState};
use crate::{constants::*, CoordinatorState};
use coordinator_pool::program::CoordinatorPool;
use shared::coordinator::CoordinatorCrunches;

#[derive(Accounts)]
#[instruction(name: String)]
pub struct CreateCrunch<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ ErrorCode::OnlyApprovedCoordinatorsAllowed
    )]
    pub coordinator: Account<'info, Coordinator>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        seeds::program = coordinator_pool_program.key(),
    )]
    pub coordinator_pool_config_account: AccountInfo<'info>,

    #[account(mut)]
    /// CHECK: This AccountInfo is safe because it's used for CPI and will be checked there
    pub coordinator_pool_data: AccountInfo<'info>,

    #[account(
        init,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + Crunch::INIT_SPACE,
        seeds = [CRUNCH_SEED.as_bytes(), name.as_bytes()],
        bump
    )]
    pub crunch: Box<Account<'info, Crunch>>,

    #[account(
        init,
        seeds = [CRUNCH_VAULT_SEED.as_bytes(), crunch.key().as_ref()],
        bump,
        payer = signer,
        token::mint = usdc_mint,
        token::authority = reward_vault_authority,
    )]
    pub reward_vault: Account<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + CoordinatorCrunches::INIT_SPACE,
        seeds = [COORDINATOR_CRUNCHES_SEED.as_bytes(), coordinator.key().as_ref()],
        bump,
    )]
    pub coordinator_crunches: Account<'info, CoordinatorCrunches>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,

    /// CHECK: This is the USDC mint
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    /// CHECK: This AccountInfo is safe because it's a checked PDA
    #[account(seeds = [CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.key().as_ref()], bump)]
    pub reward_vault_authority: AccountInfo<'info>,

    pub coordinator_pool_program: Program<'info, CoordinatorPool>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn create_crunch(
    ctx: Context<CreateCrunch>,
    name: String,
    payout_amount: u64,
    max_models_per_cruncher: u8,
) -> Result<()> {
    require!(
        name.len() <= MAX_CRUNCH_NAME_LENGTH as usize,
        ErrorCode::NameTooLong
    );

    //for this to work the coordinator needs to be registered on the coordinator pool(error 600 CoordinatorNotFound)
    //and have sufficient stake(error 6041 InsufficientSelfStakeForCoordinator)
    let coordinator_pool_program = &ctx.accounts.coordinator_pool_program;
    coordinator_pool::cpi::validate_min_stake(
        CpiContext::new(
            coordinator_pool_program.to_account_info(),
            coordinator_pool::cpi::accounts::ValidateMinStake {
                coordinator_pool_data: ctx.accounts.coordinator_pool_data.clone(),
                pool_config: ctx
                    .accounts
                    .coordinator_pool_config_account
                    .to_account_info(),
            },
        ),
        ctx.accounts.signer.key(), //it is the coordinator wallet the is registered on the pool
    )?;

    let crunch = &mut ctx.accounts.crunch;
    crunch.name = name;
    crunch.payout_amount = payout_amount;
    crunch.last_checkpoint_index = 0;
    crunch.coordinator = ctx.accounts.coordinator.key();
    crunch.bump = ctx.bumps.crunch;
    crunch.reward_vault_authority_bump = ctx.bumps.reward_vault_authority;
    crunch.reward_vault_bump = ctx.bumps.reward_vault;
    crunch.state = CrunchState::Created;
    // Store the PDA of the reward vault in your Crunch
    crunch.reward_vault = ctx.accounts.reward_vault.key();
    crunch.max_models_per_cruncher = max_models_per_cruncher;
    crunch.crunchers = Vec::new();

    let coordinator_crunches = &mut ctx.accounts.coordinator_crunches;
    if coordinator_crunches.coordinator == Pubkey::default() {
        coordinator_crunches.coordinator = ctx.accounts.coordinator.key();
    }
    coordinator_crunches.crunches.push(crunch.key());

    msg!("Created Crunch: {}", crunch.name);
    Ok(())
}
