use anchor_lang::prelude::*;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub enum FunctionType {
    Median,
    Average,
    Max,
    Min,
}

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct ModelName {
    #[max_len(32)]
    pub model_id: String,
}

#[account]
#[derive(InitSpace)]
pub struct Aggregator {
    pub authority: Pubkey,
    pub crunch: Pubkey,
    #[max_len(32)]
    pub slug: String,
    #[max_len(32)]
    pub name: String,
    #[max_len(64)]
    pub description: String,
    pub function: FunctionType,
    pub models: [[u8; 32]; 4], // top 4 models, each one with 32 letters to identify
}
