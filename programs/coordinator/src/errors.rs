use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Only Admin Can Access This Functionality")]
    OnlyAdminAllowed,
    #[msg("Only Admin Can Manage Coordinator")]
    OnlyAdminCanManageCoordinator,
    #[msg("Only Owner Can Register Coordinator")]
    OnlyOwnerCanRegisterCoordinator,
    #[msg("Only Approved Coordinators are allowed")]
    OnlyApprovedCoordinatorsAllowed,
    #[msg("Cruncher Not Registered For Crunch")]
    CruncherNotRegisteredForCrunch,
    #[msg("Cruncher already has the maximum number of models")]
    CruncherAlreadyHasMaxModels,
    #[msg("Only Crunch Authority can end a crunch")]
    OnlyAdminCanEndTheCrunch,
    #[msg("Crunch is not in the started state")]
    InvalidCrunchStateToEnd,
    #[msg("Only Crunch Authority can payout the margin")]
    OnlyAdminCanPayoutMargin,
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
    #[msg("Invalid checkpoint crunch")]
    InvalidCheckpointCrunch,
    #[msg("Too many prizes")]
    TooManyPrizes,
    #[msg("Invalid price index")]
    InvalidPriceIndex,
    #[msg("Invalid checkpoint status")]
    InvalidCheckpointStatus,
    #[msg("Prize already processed")]
    PrizeAlreadyProcessed,
    #[msg("Invalid model id")]
    InvalidModelId,
    #[msg("Previous checkpoint not finished")]
    PreviousCheckpointNotFinished,
    #[msg("Invalid previous checkpoint index")]
    InvalidPreviousCheckpointIndex,
    #[msg("Invalid model owner")]
    InvalidModelOwner,
    #[msg("Only owner can update the model")]
    OnlyOwnerCanUpdateModel,
    #[msg("Invalid wallet owner")]
    InvalidWalletOwner,
    #[msg("Crunch must be started")]
    CrunchMustBeStarted,
    #[msg("Name must be less than or equal to 32 characters")]
    NameTooLong,
    #[msg("External id must be less than or equal to 36 characters")]
    ExternalIdTooLong,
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
    #[msg("Should claim in order")]
    ShouldClaimInOrder,
    #[msg("Checkpoint already claimed")]
    CheckpointAlreadyClaimed,
    #[msg("Checkpoint too young")]
    CheckpointTooYoung,
}
