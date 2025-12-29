use crate::errors::CoordinatorPoolError;
use crate::state::address_index_map::AddressIndexMapItem;
use crate::state::epoch_claim_record::EpochClaimRecord;
use crate::state::event::{CruncherClaimTarget, ProviderClaimTarget};
use crate::utils::clock::get_current_epoch;
use crate::{
    constants::*, state::config::CoordinatorPoolConfig,
    state::coordinator_pool::CoordinatorPoolData,
};
use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

#[derive(Accounts)]
pub struct ClaimCrunchEmissions<'info> {
    pub payer: Signer<'info>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump, has_one = coordinator_pool_data)]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        mut,
        associated_token::mint = pool_config.crnch_mint,
        associated_token::authority = pool_config.key(),
    )]
    pub pool_reward_custody: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = epoch_emission_custody.mint == pool_config.crnch_mint @ CoordinatorPoolError::InvalidMint,
        constraint = epoch_emission_custody.owner == payer.key() @ CoordinatorPoolError::InvalidCrnchTokenAccountOwner,
    )]
    pub epoch_emission_custody: Account<'info, TokenAccount>,

    /// CHECK : The coordinator will be checked against data in the coordinator_pool_data
    pub coordinator: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [
            EPOCH_CLAIM_RECORD.as_bytes(),
            coordinator.key().as_ref(),
            payer.key().as_ref()
        ],
        bump = epoch_claim_record.bump,
    )]
    pub epoch_claim_record: Account<'info, EpochClaimRecord>,

    #[account(
        mut,
        seeds = [ADDRESS_INDEX_MAP_ITEM_SEED.as_bytes(), payer.key().as_ref()],
        bump = address_index_map_item.bump,
    )]
    pub address_index_map_item: Option<Account<'info, AddressIndexMapItem>>,

    pub token_program: Program<'info, Token>,
}

pub fn claim_crunch_emissions(ctx: Context<ClaimCrunchEmissions>) -> Result<u64> {
    let epoch_claim_record = &mut ctx.accounts.epoch_claim_record;
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;

    let address_index_map_item_maybe = &ctx.accounts.address_index_map_item;
    let pool_config = &ctx.accounts.pool_config;
    let pool_reward_custody = &ctx.accounts.pool_reward_custody;
    let epoch_emission_custody = &ctx.accounts.epoch_emission_custody;
    let token_program = &ctx.accounts.token_program;
    let coordinator = &ctx.accounts.coordinator;

    // Now we are claiming either cruncher rewards
    // or the total provider rewards. Maybe we should combine that completely if a cruncher can also be a provider
    // Need to decide
    let reward = if let Some(address_index_map_item) = address_index_map_item_maybe {
        let target = CruncherClaimTarget {
            cruncher_index: address_index_map_item.index,
        };
        coordinator_pool_data.claim_emission_rewards(
            &coordinator.key(),
            &target,
            epoch_claim_record.last_epoch,
            get_current_epoch()?,
        )?
    } else {
        let target = ProviderClaimTarget {
            wallet: epoch_claim_record.claimer,
        };
        coordinator_pool_data.claim_emission_rewards(
            &coordinator.key(),
            &target,
            epoch_claim_record.last_epoch,
            get_current_epoch()?,
        )?
    };

    if reward == 0 {
        epoch_claim_record.advance(coordinator_pool_data.last_updated_epoch)?;
        return Ok(0);
    }

    // transfer cruncher emissions rewards from pool_reward_custody to epoch_emission_custody
    let cpi_accounts = anchor_spl::token::Transfer {
        from: pool_reward_custody.to_account_info(),
        to: epoch_emission_custody.to_account_info(),
        authority: pool_config.to_account_info(),
    };
    let signer_seeds: &[&[&[u8]]] =
        &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];

    let transfer_ctx =
        CpiContext::new(token_program.to_account_info(), cpi_accounts).with_signer(signer_seeds);

    anchor_spl::token::transfer(transfer_ctx, reward)?;

    epoch_claim_record.advance(get_current_epoch()?)?;
    Ok(reward)
}
