use anchor_lang::prelude::Pubkey;

use coordinator::constants::{CONFIG_SEED, COORDINATOR_SEED, CRUNCH_SEED};

pub fn config_pda() -> Pubkey {
    Pubkey::find_program_address(&[CONFIG_SEED.as_bytes()], &coordinator::ID).0
}

pub fn coordinator_pda(owner: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[COORDINATOR_SEED.as_bytes(), owner.as_ref()],
        &coordinator::ID,
    )
    .0
}

pub fn crunch_pda(name: &str) -> Pubkey {
    Pubkey::find_program_address(&[CRUNCH_SEED.as_bytes(), name.as_bytes()], &coordinator::ID).0
}
