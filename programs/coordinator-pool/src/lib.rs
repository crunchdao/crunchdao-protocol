pub mod errors;

mod instructions;
pub use instructions::*;

mod constants;
pub use constants::*;

mod state;
pub use state::*;

mod utils;
pub use utils::*;

use utils::types::frac64;

use anchor_lang::prelude::*;

declare_id!("EPub1ykNBPdYLSDfb8RV6iZ8EYFMvVs5fBvaWiCgdRnS");

#[program]
pub mod coordinator_pool {
    use super::*;

    pub fn initialize_pool(
        ctx: Context<InitializePool>,
        reward_program_authority: Pubkey,
        y: frac64,
    ) -> Result<()> {
        instructions::admin::initialize_pool::initialize_pool(ctx, reward_program_authority, y)
    }

    /*pub fn update_config(ctx: Context<UpdateConfig>, config: CoordinatorPoolConfig) -> Result<()> {
        instructions::admin::update_config::update_config(ctx, config)
    }

    pub fn claim(ctx: Context<Claim>) -> Result<()> {
         instructions::claim::claim(ctx)
     }

    pub fn advance_pool(ctx: Context<AdvancePool>) -> Result<()> {
         instructions::advance_pool::advance_pool(ctx)
     }

     pub fn stake(ctx: Context<Stake>, coordinator: Pubkey, amount: u64) -> Result<()> {
         instructions::stake::stake(ctx, coordinator, amount)
     }*/
}
