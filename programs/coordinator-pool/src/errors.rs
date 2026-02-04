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
    #[msg("Invalid crunch: crunch pubkey cannot be default")]
    InvalidCrunch,
    //this one needs to be here for compatibility with staking errors, there should be a better way to do this
    #[msg("Too much exposure to coordinator pool")]
    TooMuchExposureToCoordinatorPool,
    InvalidSlashCustodyAccount,
    #[msg("Only staking admin authority can perform this action")]
    StakingAdminAuthorityRequired,
    CoordinatorAlreadyExists,
    #[msg("Invalid epoch range: end epoch must be greater than start epoch")]
    InvalidEpochRange,
    #[msg("Maximum number of seasons (12) reached")]
    TooManySeasons,
    #[msg("Season overlaps with an existing season")]
    SeasonOverlap,
    #[msg("Invalid season index")]
    InvalidSeasonIndex,
    #[msg("Season is already locked with coordinators")]
    SeasonAlreadyLocked,
    #[msg("No coordinators available to lock for the season")]
    NoCoordinatorsToLock,
    #[msg("Too many coordinators for season (max 20)")]
    TooManyCoordinatorsForSeason,
    #[msg("Maximum crunch slots reached per coordinator (max 5)")]
    MaxCrunchSlotsReached,
    #[msg("No active season")]
    NoActiveSeason,
    #[msg("No proposed reward program authority has been set")]
    NoProposedRewardAuthority,
    #[msg("Only the proposed reward program authority can accept")]
    OnlyProposedRewardAuthorityCanAccept,
    #[msg("An arithmetic operation unexpectedly overflowed")] //6015
    GenericOverflow,
    #[msg("Stake positions account does not match the staking account owner")]
    InvalidStakePositionsAccount,
    #[msg("Invalid slash custody token account")]
    InvalidSlashCustody,
    #[msg("Slash ratio must be between 0 and 1,000,000 (0-100%)")]
    InvalidSlashRatio,
    #[msg("Invalid CRNCH mint")]
    InvalidMint,
    #[msg("Invalid token account owner")]
    InvalidCrnchTokenAccountOwner,
    #[msg("Slash event has expired (epoch window passed)")]
    SlashEventExpired,
    #[msg("Coordinator's active stake is below the minimum required amount")]
    CoordinatorMinActivationAmountViolation,
    #[msg("Insufficient self-stake for coordinator activation")]
    InsufficientSelfStakeForCoordinator,
    #[msg("An arithmetic operation unexpectedly underflowed")]
    GenericUnderflow,
    #[msg("Base emission value is too high")]
    BaseEmissionTooHigh,
    #[msg("Crunch emission amount exceeds maximum allowed")]
    CrunchEmissionAmountExceedsMax,
    #[msg("Invalid emission config: percentages must sum to 100%")]
    InvalidEmissionConfig,
    #[msg("Invalid crunch fund percentage: cruncher, data provider, and compute provider percentages must sum to 100%")]
    InvalidEmissionPercentage,
    #[msg("Season is locked")]
    SeasonIsLocked,
    #[msg("Crunch needs fund config")]
    MissingCrunchFundConfig,
    #[msg("Invalid coordinator in slash event")]
    InvalidCoordinatorInSlashEvent,
    #[msg("Too many crunchers for checkpoint")]
    TooManyCrunchers,
    #[msg("Too many compute providers for checkpoint")]
    TooManyComputeProviders,
    #[msg("Too many data providers for checkpoint")]
    TooManyDataProviders,
    #[msg("Only reward program authority can perform this action")]
    RewardProgramAuthorityRequired,
    #[msg("Invalid emission checkpoints account")]
    InvalidEmissionCheckpointsAccount,
    #[msg("Crunch must be in Started state")]
    InvalidCrunchState,
    #[msg("Cruncher pubkeys and rewards arrays must have the same length")]
    MismatchedCruncherArrayLengths,
    #[msg("Compute provider pubkeys and rewards arrays must have the same length")]
    MismatchedComputeProviderArrayLengths,
    #[msg("Data provider pubkeys and rewards arrays must have the same length")]
    MismatchedDataProviderArrayLengths,
    #[msg("The coordinator does not own this crunch")]
    InvalidCoordinatorForCrunch,
    #[msg("Advance epoch before adding more emission checkpoints")]
    CheckpointBufferNeedsAdvancing,
    #[msg("Only Approved Coordinators are allowed")]
    OnlyApprovedCoordinatorsAllowed,
    #[msg("Only valid crunchers are allowed")]
    OnlyValidCrunchersAllowed,
    #[msg("Invalid address index map")]
    InvalidAddressIndexMap,
    #[msg("Invalid owner of account")]
    InvalidAccountOwner,
    #[msg("Ran out of address index space")]
    InvalidAddressIndexOverflow,
    #[msg("Invalid cruncher index")]
    InvalidCruncherIndex,
    #[msg("Unmapped cruncher index")]
    UnmappedCruncherIndex,
    #[msg("Invalid data provider index")]
    InvalidDataProviderIndex,
    #[msg("Unmapped data provider index")]
    UnmappedDataProviderIndex,
    #[msg("Invalid compute provider index")]
    InvalidComputeProviderIndex,
    #[msg("Unmapped compute provider index")]
    UnmappedComputeProviderIndex,
    #[msg("Invalid checkpoint claim record")]
    InvalidClaimRecord,
    #[msg("Invalid checkpoint claim record owner")]
    InvalidClaimRecordOwner,
    #[msg("Cruncher not registered for this crunch")]
    CruncherNotRegisteredForCrunch,
    #[msg("Data provider not registered for this crunch")]
    DataProviderNotRegisteredForCrunch,
    #[msg("Compute provider not registered for this crunch")]
    ComputeProviderNotRegisteredForCrunch,
    #[msg("Cannot claim future epoch")]
    EpochClaimNeedsAdvance,
    #[msg("Cruncher claim record is missing")]
    MissingCruncherClaimRecord,
    #[msg("Coordinator must be active")]
    CoordinatorNotActive,
    DelegationUnderflow,
    DelegationOverflow,
    #[msg("Model not found in shard")]
    ModelNotFound,
    #[msg("Model not found in crunch")]
    ModelNotFoundInCrunch,
    #[msg("Wrong Shard address")]
    WrongShardAddress,
    #[msg("Shard is full")]
    ShardFull,
    #[msg("Wrong shard index")]
    WrongShardIndex,
    #[msg("Outdated crunch model accounting, needs advance")]
    OutdatedCrunchModelAccounting,
    #[msg("Crunch does not own the models")]
    InvalidCrunchModels,
    #[msg("Non model owner cannot stake on model")]
    NotModelOwner,
    #[msg("Shard account not provided in remaining accounts")]
    ShardAccountNotProvided,
    #[msg("Failed to deserialize shard account")]
    FailedToDeserializeShard,
    #[msg("Failed to serialize shard account")]
    FailedToSerializeShard,
    #[msg("Model not found in shard")]
    ModelNotFoundInShard,
    #[msg("Stake account owner does not match the cruncher wallet")]
    InvalidStakeAccountOwner,
    #[msg("invalid crunch rewards combination")]
    InvalidCrunchRewards,
    #[msg("Too many models in advance request")]
    TooManyModels,
}
