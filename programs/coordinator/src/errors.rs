use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Only Admin Can Update Authority")]
    OnlyAdminCanUpdateAuthority,
    #[msg("Only Admin Can Approve Coordinator")]
    OnlyOwnerCanApproveCoordinator,
    #[msg("Only Owner Can Register Coordinator")]
    OnlyOwnerCanRegisterCoordinator,
    #[msg("Only Approved Coordinators Can Create Crunch")]
    OnlyApprovedCoordinatorsCanCreateCrunch,
    #[msg("Cruncher Not Registered For Crunch")]
    CruncherNotRegisteredForCrunch,
    #[msg("Cruncher already has the maximum number of models")]
    CruncherAlreadyHasMaxModels,
    #[msg("Model index out of bounds")]
    ModelIndexOutOfBounds,
    #[msg("Only Crunch Authority can end a crunch")]
    OnlyAdminCanEndTheCrunch,
    #[msg("Crunch is not in the started state")]
    InvalidCrunchStateToEnd,
    #[msg("Only Crunch Authority can upload the leaderboard")]
    OnlyAdminCanUploadLeaderboard,
    #[msg("Crunch is not in the ended state")]
    InvalidCrunchStateToUploadLeaderboard,
    #[msg("Only Crunch Authority can payout the margin")]
    OnlyAdminCanPayoutMargin,
    #[msg("Crunch is not in the leaderboard uploaded state")]
    InvalidCrunchStateToPayoutMargin,
    #[msg("Only Crunch Authority can payout the rewards")]
    OnlyAdminCanPayoutRewards,
    #[msg("Crunch is not in the leaderboard uploaded state")]
    InvalidCrunchStateToPayoutRewards,
    #[msg("Leaderboard entry has already been paid out")]
    AlreadyPaidout,
    #[msg("Invalid Cruncher Wallet")]
    InvalidCruncherWallet,
    #[msg("Only Crunch Authority can start a crunch")]
    OnlyAdminCanStartTheCrunch,
    #[msg("Crunch is not in the created state")]
    InvalidCrunchStateToStart,
    #[msg("Reward vault has insuccient funds")]
    RewardVaultInsufficientFunds,
    #[msg("Crunch rewards are not distributed yet")]
    CrunchNotDistributed,
    #[msg("Only Crunch Authority can withdraw USDC")]
    OnlyAdminCanWithdrawUsdcTheCrunch,
    #[msg("Model to update not found")]
    ModelToUpdateNotFound,
    #[msg("Only the crunch owner can manage a payout checkpoint")]
    OnlyCrunchOwnerCanManagePayoutCheckpoint,
    #[msg("Too many prizes")]
    TooManyPrizes,
    #[msg("Invalid checkpoint interval")]
    InvalidCheckpointInterval,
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
}
