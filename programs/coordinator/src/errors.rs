use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Only Admin Can Update Authority")]
    OnlyAdminCanUpdateAuthority,
    #[msg("Only Admin Can Approve Coordinator")]
    OnlyAdminApproveCoordinator,
}
