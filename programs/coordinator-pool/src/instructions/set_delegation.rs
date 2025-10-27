#![allow(unused_variables)]
#![allow(unused_imports)]

use anchor_lang::prelude::*;

use crate::{
    constants::*,
    state::coordinator_pool::{CoordinatorPoolConfig, CoordinatorPoolData},
};

//TODO: remove this when going to mainnet

#[derive(Accounts)]
pub struct SetDelegation<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = coordinator_pool_data
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,
}

pub fn set_delegation(
    ctx: Context<SetDelegation>,
    coordinator_index: u8,
    total_delegation: u64,
    delta_delegation: i64,
    total_self_delegation: u64,
    delta_self_delegation: i64,
) -> Result<()> {
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;

    let index = coordinator_index as usize;

    // Set other delegation
    coordinator_pool_data.del_state[index].total_delegation = total_delegation;
    coordinator_pool_data.del_state[index].delta_delegation = delta_delegation;

    // Set self delegation
    coordinator_pool_data.self_del_state[index].total_delegation = total_self_delegation;
    coordinator_pool_data.self_del_state[index].delta_delegation = delta_self_delegation;

    msg!(
        "Set delegation for coordinator index {}: del_total={}, del_delta={}, self_del_total={}, self_del_delta={}",
        coordinator_index,
        total_delegation,
        delta_delegation,
        total_self_delegation,
        delta_self_delegation
    );

    Ok(())
}
