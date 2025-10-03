use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Insufficient CRNCH Tokens")]
    InsufficientCRNCHTokens,

    #[msg("Insufficient Shares")]
    InsufficientShares,

    #[msg("Only Admin Can Update Config")]
    OnlyAdminCanUpdateConfig,

    #[msg("Only Admin Allowed")]
    OnlyAdminAllowed,

    #[msg("Staking Pool Not Found")]
    StakingPoolNotFound,

    #[msg("Staking Pool Position Not Found")]
    StakingPoolPositionNotFound,

    #[msg("An arithmetic operation unexpectedly overflowed")] //6015
    GenericOverflow,

    #[msg("Checkpoint staking rewards has already been paid out")]
    CheckpointAlreadyPaidOut,
    #[msg("Checkpoint coordinator does not match staking pool coordinator")]
    CheckpointCoordinatorMismatch,
    #[msg("No stakers in pool to distribute rewards")]
    NoStakersInPool,
    #[msg("Stream address in the mapping does not match the provided account")]
    StreamflowAddressMismatch,
    #[msg("Stream mapping account is required when providing a stream account")]
    StreamflowMappingRequired,
    #[msg("Stream metadata account has an unexpected size")]
    InvalidStreamDataSize,
    #[msg("Failed to borrow account data")]
    BorrowFailed,
    #[msg("Stream metadata data is malformed")]
    InvalidStreamData,
}
