use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Insufficient CRNCH Tokens")]
    InsufficientCRNCHTokens,

    #[msg("Insufficient Shares")]
    InsufficientShares,

    #[msg("Only Admin Can Update Config")]
    OnlyAdminCanUpdateConfig,

    #[msg("Staking Pool Not Found")]
    StakingPoolNotFound,

    #[msg("Staking Pool Position Not Found")]
    StakingPoolPositionNotFound,

    #[msg("An arithmetic operation unexpectedly overflowed")] //6015
    GenericOverflow,
}
