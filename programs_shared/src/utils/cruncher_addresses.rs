use anchor_lang::prelude::*;

use crate::constants::{CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, CRUNCHER_SEED_CONSTANT};

pub fn claim_record_address_for_cruncher_wallet(
    cruncher_wallet: &Pubkey,
    crunch_address: &Pubkey,
) -> Pubkey {
    let cruncher_address = Pubkey::find_program_address(
        &[CRUNCHER_SEED_CONSTANT.as_bytes(), cruncher_wallet.as_ref()],
        &crate::ID,
    )
    .0;

    Pubkey::find_program_address(
        &[
            CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT.as_bytes(),
            crunch_address.as_ref(),
            cruncher_address.as_ref(),
        ],
        &crate::ID,
    )
    .0
}
