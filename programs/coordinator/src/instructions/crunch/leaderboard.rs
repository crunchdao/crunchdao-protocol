use anchor_lang::prelude::*;

use crate::state::{Leaderboard, LeaderboardEntry, Crunch, CrunchState};
use crate::constants::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Only Crunch Authority can upload the leaderboard")]
    OnlyAdminCanUploadLeaderboard,
    #[msg("Crunch is not in the ended state")]
    InvalidCrunchState,
}

#[derive(Accounts)]
pub struct UpdateLeaderboard<'info> {
    #[account(
        mut,
        constraint = signer.key() != crunch.key())]
    pub signer: Signer<'info>,
    #[account(
        init, 
        payer = signer, 
        space = 8 + Leaderboard::INIT_SPACE,
        seeds = [LEADERBOARD_SEED.as_bytes(), crunch.slug.as_bytes()],
        bump,
    )]
    pub leaderboard: Account<'info, Leaderboard>,
    #[account(mut)]
    pub crunch: Account<'info, Crunch>,
    pub system_program: Program<'info, System>
}

pub fn update_leaderboard(ctx: Context<UpdateLeaderboard>, entries: Vec<LeaderboardEntry>) -> Result<()> {

  let crunch = &mut ctx.accounts.crunch;
  if crunch.state != CrunchState::Ended {
      return Err(ErrorCode::InvalidCrunchState.into());
  }

  if ctx.accounts.signer.key() != crunch.authority {
      return Err(ErrorCode::OnlyAdminCanUploadLeaderboard.into());
  }

  let total_rewards = entries.iter().map(|entry| entry.reward as u32).sum::<u32>();

  let leaderboard = &mut ctx.accounts.leaderboard;
  // Set the leaderboard entries
  leaderboard.entries = entries;
  leaderboard.total_rewards = total_rewards;
  leaderboard.distributed_rewards = 0;

  ctx.accounts.crunch.state = CrunchState::LeaderboardUploaded;
  
  Ok(())
}
