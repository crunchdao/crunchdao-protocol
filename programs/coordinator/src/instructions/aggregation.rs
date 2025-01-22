use anchor_lang::prelude::*;
use crate::events::AggregatorPromoted;
use crate::state::{Crunch, Aggregator, FunctionType};


#[derive(Accounts)]
#[instruction(crunch_slug: String, slug: String, name: String, description: String)]
pub struct CreateAggregator<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        init, 
        payer = signer, 
        space = 8 + Aggregator::INIT_SPACE,
        seeds = [slug.as_bytes()],
        bump,
    )]
    pub aggregator: Account<'info, Aggregator>,
    #[account(
        seeds = [crunch_slug.as_bytes()], 
        bump
    )]
    pub crunch: Account<'info, Crunch>, 
    pub system_program: Program<'info, System>
}

pub fn create_aggregation(
  ctx: Context<CreateAggregator>, 
  _crunch_slug: String,
  slug: String,
  name: String,
  description: String,
  function_type: FunctionType,
  models: String,
) -> Result<()>{
  let aggregator = &mut ctx.accounts.aggregator;
  aggregator.slug = slug;
  aggregator.name = name;
  aggregator.description = description;
  aggregator.function = function_type;
  aggregator.crunch = ctx.accounts.crunch.key(); 
   // There must be an easier way to do this lol
  for (i, model) in models.split(',').enumerate() {
      if i < aggregator.models.len() {
          // Convert the string to bytes, pad or truncate to fit in [u8; 32]
          let bytes = model.as_bytes();
          let mut padded_bytes = [0u8; 32];
          padded_bytes[..bytes.len()].copy_from_slice(&bytes);
          aggregator.models[i] = padded_bytes;
      }
  }
  msg!("Created Aggregator: {}", aggregator.name);
  Ok(())
}


#[derive(Accounts)]
#[instruction(crunch_seed: String, aggregator_seed: String)]
pub struct SetCurrenCrunchMain<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut, seeds = [crunch_seed.as_bytes()], bump)]
    pub crunch: Account<'info, Crunch>,

    #[account(mut, seeds = [aggregator_seed.as_bytes()], bump)]
    pub aggregator: Account<'info, Aggregator>,

    pub system_program: Program<'info, System>
}


pub fn set_main_aggregation(
  ctx: Context<SetCurrenCrunchMain>, 
  _crunch_seed: String,
  _aggregator_seed: String,
) -> Result<()> {
  let crunch = &mut ctx.accounts.crunch;
  crunch.current_main = ctx.accounts.aggregator.key();

  msg!("Set new main: {}", ctx.accounts.aggregator.key());

  // Emit AggregatorPromoted 
  emit!(AggregatorPromoted {
      crunch_pubkey: crunch.key(),
      aggregator_pubkey: crunch.current_main,
  });

  Ok(())
}