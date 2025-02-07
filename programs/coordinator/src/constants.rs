use anchor_lang::prelude::*;

#[constant]
pub const COORDINATOR_SEED: &str = "coordinator";

#[constant]
pub const LEADERBOARD_SEED: &str = "leaderboard";

#[constant]
pub const CONFIG_SEED: &str = "config";

#[constant]
pub const CRUNCH_SEED: &str = "crunch";

#[constant]
pub const CRUNCH_AUTHORITY_SEED: &str = "crunch_deposit_authority";

#[constant]
pub const CRUNCH_VAULT_SEED: &str = "crunch_vault";

#[constant]
pub const CRUNCHER_SEED: &str = "cruncher";

#[constant]
pub const CRUNCH_MODELS_SEED: &str = "crunch_models";

#[constant]
pub const MODEL_SEED: &str = "model";

#[constant]
pub const PAYOUT_CHECKPOINT_SEED: &str = "payout_checkpoint";


pub const ANCHOR_DISCRIMINATOR: usize = 8;
