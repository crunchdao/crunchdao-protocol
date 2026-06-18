use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Only Admin Can Access This Functionality")]
    OnlyAdminAllowed,
    #[msg("Only Admin Can Manage Coordinator")]
    OnlyAdminCanManageCoordinator,
    #[msg("Only Approved Coordinators are allowed")]
    OnlyApprovedCoordinatorsAllowed,
    #[msg("Cruncher Not Registered For Crunch")]
    CruncherNotRegisteredForCrunch,
    #[msg("Cruncher already has the maximum number of models")]
    CruncherAlreadyHasMaxModels,
    #[msg("Crunch is not in the started state")]
    InvalidCrunchStateToEnd,
    #[msg("Crunch is not in end state")]
    InvalidCrunchStateToPayoutMargin,
    #[msg("Only Crunch Authority can start a crunch")]
    OnlyAdminCanStartTheCrunch,
    #[msg("Crunch is not in the created state")]
    InvalidCrunchStateToStart,
    #[msg("Reward vault has insufficient funds")]
    RewardVaultInsufficientFunds,
    #[msg("Crunch margins are not paid out yet")]
    CrunchMarginNotPaidout,
    #[msg("Only Crunch Authority can withdraw USDC")]
    OnlyAdminCanWithdrawUsdcTheCrunch,
    #[msg("Model to update not found")]
    ModelToUpdateNotFound,
    #[msg("Only the crunch owner can manage a payout checkpoint")]
    OnlyCrunchOwnerCanManagePayoutCheckpoint,
    #[msg("Too many prizes")]
    TooManyPrizes,
    #[msg("No prizes")]
    NoPrizes,
    #[msg("Only owner can update the model")]
    OnlyOwnerCanUpdateModel,
    #[msg("Crunch must be started")]
    CrunchMustBeStarted,
    #[msg("Name must be less than or equal to 32 characters")]
    NameTooLong,
    #[msg("Metadata must be less than or equal to 1000 bytes")]
    MetadataTooLong,
    #[msg("No proposed admin")]
    NoProposedAdmin,
    #[msg("Only proposed admin can accept")]
    OnlyProposedAdminCanAccept,
    #[msg("Invalid burn margin percentage")]
    InvalidBurnMarginPercentage,
    #[msg("Invalid foundation margin percentage")]
    InvalidFoundationMarginPercentage,
    #[msg("Prizes already loaded")]
    PrizesAlreadyLoaded,
    #[msg("Checkpoint too young")]
    CheckpointTooYoung,
    #[msg("One claimable prize per checkpoint per cruncher")]
    OneClaimablePrizePerCheckpointPerCruncher,
    #[msg("Invalid checkpoint index")]
    InvalidCheckpointIndex,
    #[msg("zero copy crunch models account already setup")]
    ZeroCopyCrunchModelsAlreadySetup,
    #[msg("Active models overflow")]
    ActiveModelsOverflow,
    #[msg("Crunch models account missing")]
    CrunchModelsAccountMissing,
    #[msg("Crunch models zero copy account missing")]
    CrunchModelsZeroCopyAccountMissing,
    #[msg("Crunch models configuration mismatch")]
    CrunchModelsConfigMismatch,
    #[msg("Crunch models account mismatch")]
    CrunchModelsMismatch,
    #[msg("Invalid hotkey")]
    InvalidHotkey,
    #[msg("Invalid token account in sweep_token_accounts")]
    SweepTokenAccountsInvalidTokenAccount,
    #[msg("Invalid token account owner in sweep_token_accounts")]
    SweepTokenAccountsInvalidTokenAccountOwner,
    #[msg("Invalid mint in sweep_token_accounts")]
    SweepTokenAccountsMintMismatch,
    #[msg("Only the coordinator owner can set the certificate")]
    OnlyCoordinatorOwnerCanSetCertificate,
    #[msg("Invalid certificate slot (must be 0 or 1)")]
    InvalidCertificateSlot,
    #[msg("Invalid certificate hash (must not be all zeros)")]
    InvalidCertificateHash,
    #[msg("Cannot rescue funds into the same account")]
    CannotRescueIntoSelf,
    #[msg("Only the coordinator can rescue funds")]
    OnlyCoordinatorCanRescueFunds,
}
