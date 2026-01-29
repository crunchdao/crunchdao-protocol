use std::u16;

use anchor_lang::prelude::*;

use shared::{
    constants::{
        ANCHOR_DISCRIMINATOR_CONSTANT, CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT,
        COORDINATOR_SEED_CONSTANT, CRUNCHER_SEED_CONSTANT, MAX_COORDINATOR_NAME_LENGTH_SHARED,
    },
    cruncher::MAX_CRUNCHER_NAME_LENGTH_SHARED,
};

#[constant]
pub const SMP_HOTKEY: &str = "smp_hotkey";

#[constant]
pub const COORDINATOR_SEED: &str = COORDINATOR_SEED_CONSTANT;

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
pub const CRUNCHER_SEED: &str = CRUNCHER_SEED_CONSTANT;

#[constant]
pub const CRUNCH_MODELS_SEED: &str = "crunch_models";

#[constant]
pub const CRUNCH_MODELS_CONFIG_SEED: &str = "crunch_models_config";

#[constant]
pub const MODEL_SEED: &str = "model";

#[constant]
pub const CHECKPOINT_SEED: &str = "payout_checkpoint";

#[constant]
pub const CHECKPOINT_CLAIM_RECORD_SEED: &str = CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT;

#[constant]
pub const MAX_CRUNCH_NAME_LENGTH: u8 = 32;

#[constant]
pub const MAX_COORDINATOR_NAME_LENGTH: u8 = MAX_COORDINATOR_NAME_LENGTH_SHARED;

#[constant]
pub const MAX_CRUNCHER_NAME_LENGTH: u8 = MAX_CRUNCHER_NAME_LENGTH_SHARED;

#[constant]
pub const MAX_MODEL_FIELD_LENGTH: u8 = 40;

#[constant]
pub const MAX_METADATA_FIELD_LENGTH: u16 = 1000;

#[constant]
pub const MAX_BURN_MARGIN_PERCENTAGE: u8 = 10;

#[constant]
pub const CRUNCH_REGISTRATION_STATE_SEED: &str = "crunch_registration_state_2";

#[constant]
pub const MAX_FOUNDATION_MARGIN_PERCENTAGE: u8 = 10;

//experimentally determined cutoff for transaction size is around 60
//over that you get the error
//Transaction too large: 1242 > 1232
#[constant]
pub const MAX_PRIZES_IN_BATCH: u8 = 60;

#[constant]
pub const MAX_PRIZES_IN_CHECKPOINT: u16 = shared::checkpoint::MAX_PRIZES_IN_CHECKPOINT;

pub const ANCHOR_DISCRIMINATOR: usize = ANCHOR_DISCRIMINATOR_CONSTANT;
