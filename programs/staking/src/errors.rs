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

    #[msg("An arithmetic operation unexpectedly overflowed")]
    GenericOverflow,
    #[msg("An arithmetic operation unexpectedly underflowed")]
    GenericUnderflow,
    #[msg("Epoch duration is 0")] //6011
    ZeroEpochDuration,
    #[msg("Checkpoint staking rewards has already been paid out")]
    CheckpointAlreadyPaidOut,
    #[msg("Checkpoint coordinator does not match staking pool coordinator")]
    CheckpointCoordinatorMismatch,
    #[msg("No stakers in pool to distribute rewards")]
    NoStakersInPool,
    #[msg("Streamflow address in the metadata does not match the provided account")]
    StreamflowAddressMismatch,
    #[msg("Streamflow metadata account is required when providing a streamflow address")]
    StreamflowMetadataRequired,
    #[msg("Stream metadata account has an unexpected size")]
    InvalidStreamDataSize,
    #[msg("Failed to borrow account data")]
    BorrowFailed,
    #[msg("Stream metadata data is malformed")]
    InvalidStreamData,
    #[msg("Error deserializing position")]
    PositionSerDe,
    #[msg("Position out of bounds")]
    PositionOutOfBounds,
    #[msg("Number of position limit reached")]
    TooManyPositions,
    #[msg("The slash ratio should be between 0 and 1")]
    InvalidSlashRatio,
    #[msg("You cannot create an empty position")]
    CreateEmptyPosition,
    #[msg("The target account is missing")]
    MissingTargetAccount,
    #[msg("Only coordinator target accounts are supported")]
    OnlyCoordinatorTargetAccountSupported,
    #[msg("The pool authority hasn't been passed or doesn't match the target")]
    InvalidPoolAuthority,
    #[msg("Too much exposure")]
    TooMuchExposure,
    #[msg("Insufficient withdrawable balance")]
    InsufficientWithdrawableBalance,
    ClosePositionWithZero,
    UnexpectedTargetAccount,
    AmountBiggerThanPosition,
    PositionNotInUse,
    WrongTarget,
    #[msg("No proposed admin authority has been set")]
    NoProposedAdmin,
    #[msg("Only the proposed admin can accept the authority")]
    OnlyProposedAdminCanAccept,
    #[msg("Position already unlocking")]
    AlreadyUnlocking,
    #[msg("Invalid position locking state")]
    InvalidPositionLockingState,
    #[msg("To slash amount is larger than position amount")]
    InvalidSlashAmount,
    #[msg("Invalid program data account")]
    InvalidProgramData,
    #[msg("Program has no upgrade authority")]
    NoUpgradeAuthority,
    #[msg("Only the program upgrade authority can initialize the config")]
    UnauthorizedInitializer,
}
