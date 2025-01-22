use anchor_lang::prelude::*;

#[constant]
pub const COORDINATOR_SEED: &str = "coordinator";

#[constant]
pub const LEADERBOARD_SEED: &str = "leaderboard";

#[constant]
pub const CONFIG_SEED: &str = "config";

#[constant]
pub const CRUNCH_AUTHORITY_SEED: &str = "crunch_deposit_authority";

#[constant]
pub const CRUNCH_VAULT_SEED: &str = "crunch_vault";

pub const ANCHOR_DISCRIMINATOR: usize = 8;
