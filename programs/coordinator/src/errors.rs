use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Only Admin Can Update Authority")]
    OnlyAdminCanUpdateAuthority,
    #[msg("Only Owner Can Set Main Aggregator")]
    OnlyOwnerCanSetMainAggregator,
    #[msg("Only Admin Can Approve Coordinator")]
    OnlyOwnerCanApproveCoordinator,
    #[msg("Only Owner Can Register Coordinator")]
    OnlyOwnerCanRegisterCoordinator,
    #[msg("Only Approved Coordinators Can Create Crunch")]
    OnlyApprovedCoordinatorsCanCreateCrunch,
    #[msg("Only Coordinator Can Create Crunch")]
    OnlyCoordinatorCanCreateCrunch,
}
