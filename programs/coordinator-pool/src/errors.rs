use anchor_lang::error_code;

#[error_code]
pub enum CoordinatorPoolError {
    CoordinatorNotFound,
    CoordinatorOrRewardAuthorityNeedsToSign,
    StakeAccountOwnerNeedsToSign,
    OutdatedCoordinatorAccounting,
    TooManyCoordinator,
    UnexpectedPositionState,
    PoolDataAlreadyUpToDate,
    OutdatedCoordinatorCaps,
    OutdatedDelegatorAccounting,
    CurrentStakeAccountShouldBeUndelegated,
    NewStakeAccountShouldBeUndelegated,
    CoordinatorStakeAccountMismatch,
    ThisCodeShouldBeUnreachable,
    InsufficientRewards,
    #[msg("Start epoch of the reward program is before the current epoch")]
    InvalidStartEpoch,
    UnverifiedCoordinatorCaps,
    #[msg("Slash event indexes must be sequential and start at 0")]
    InvalidSlashEventIndex,
    InvalidRewardProgramAuthority,
    InvalidPoolDataAccount,
    #[msg("Slashes must be executed in order of slash event index")]
    WrongSlashEventOrder,
    #[msg("Coordinator custody account required")]
    CoordinatorCustodyAccountRequired,
    #[msg("Delegation fee must not be greater than 100%")]
    InvalidDelegationFee,
    InvalidCoordinator,
    #[msg("Y should not be greater than 1%")]
    InvalidY,
    InvalidSlashCustodyAccount,
    #[msg("Only staking admin authority can perform this action")]
    StakingAdminAuthorityRequired,
    CoordinatorAlreadyExists,
}
