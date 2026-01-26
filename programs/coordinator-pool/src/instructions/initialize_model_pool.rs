use crate::state::{get_shard_index, ModelShard, PoolHeader};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct InitializePoolHeader<'info> {
    #[account(
        init,
        payer = payer,
        space = PoolHeader::LEN,
        seeds = [b"pool-header", crunch.key().as_ref()],
        bump
    )]
    pub header: Account<'info, PoolHeader>,

    #[account(
        init,
        payer = payer,
        space = ModelShard::MAX_SIZE,
        seeds = [
            b"model-shard",
            header.key().as_ref(),
            &0u32.to_le_bytes()
        ],
        bump
    )]
    pub first_shard: Account<'info, ModelShard>,

    /// CHECK: The crunch this pool belongs to
    pub crunch: AccountInfo<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn initialize_pool_header(
    ctx: Context<InitializePoolHeader>,
    staking_threshold: u64,
    c_fac: u64,
    mm_fuc: u64,
) -> Result<()> {
    let header = &mut ctx.accounts.header;
    let first_shard = &mut ctx.accounts.first_shard;

    header.crunch = ctx.accounts.crunch.key();
    header.staking_threshold = staking_threshold;
    header.c_fac = c_fac;
    header.mm_fuc = mm_fuc;
    header.num_models = 0;
    header.total_stake = 0;
    header.total_effective_stake = 0;

    first_shard.pool = header.key();
    first_shard.shard_index = 0;
    first_shard.models = Vec::new();

    msg!("Initialized pool header for crunch: {}", header.crunch);
    msg!("Initialized first shard (index 0)");

    Ok(())
}

#[derive(Accounts)]
#[instruction(model: Pubkey, total_stake: u64)]
pub struct AddModel<'info> {
    #[account(mut)]
    pub header: Account<'info, PoolHeader>,

    #[account(mut)]
    pub current_shard: Account<'info, ModelShard>,

    #[account(mut)]
    pub payer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn add_model(ctx: Context<AddModel>, model: Pubkey, total_stake: u64) -> Result<()> {
    let header = &mut ctx.accounts.header;
    let expected_shard_index = get_shard_index(header.num_models);

    // Verify the shard is correct
    let expected_shard_key = Pubkey::find_program_address(
        &[
            b"model-shard",
            header.key().as_ref(),
            &expected_shard_index.to_le_bytes(),
        ],
        ctx.program_id,
    )
    .0;

    require_keys_eq!(
        ctx.accounts.current_shard.key(),
        expected_shard_key,
        crate::state::CrunchModelPoolError::ShardFull
    );

    let shard = &mut ctx.accounts.current_shard;

    // Initialize shard if this is the first time
    if shard.models.is_empty() && shard.pool == Pubkey::default() {
        shard.pool = header.key();
        shard.shard_index = expected_shard_index;
    }

    // Add model to shard
    shard.models.push(crate::state::DelegationState {
        model,
        total_stake,
        delta_stake: 0,
    });

    // Update header
    header.total_stake += total_stake;
    header.num_models += 1;

    msg!(
        "Added model {} to shard {} (total models: {})",
        model,
        shard.shard_index,
        header.num_models
    );

    Ok(())
}

#[derive(Accounts)]
#[instruction(model: Pubkey, hint_shard_index: u32)]
pub struct UpdateModelStake<'info> {
    #[account(mut)]
    pub header: Account<'info, PoolHeader>,

    #[account(
        mut,
        seeds = [
            b"model-shard",
            header.key().as_ref(),
            &hint_shard_index.to_le_bytes()
        ],
        bump
    )]
    pub shard: Account<'info, ModelShard>,
}

pub fn update_model_stake(
    ctx: Context<UpdateModelStake>,
    model: Pubkey,
    _hint_shard_index: u32,
    new_stake: u64,
) -> Result<()> {
    let header = &mut ctx.accounts.header;
    let shard = &mut ctx.accounts.shard;

    // Linear search in this shard (~200 models, very fast)
    let model_state = shard
        .models
        .iter_mut()
        .find(|m| m.model == model)
        .ok_or(error!(crate::state::CrunchModelPoolError::ModelNotFound))?;

    let old_stake = model_state.total_stake;
    model_state.total_stake = new_stake;

    // Update header aggregate
    header.total_stake = header.total_stake - old_stake + new_stake;

    msg!(
        "Updated model {} stake from {} to {}",
        model,
        old_stake,
        new_stake
    );

    Ok(())
}
