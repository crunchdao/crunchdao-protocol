use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CheckpointPrizeRequest {
    pub prize: u64,
    pub cruncher_index: u16,
}
