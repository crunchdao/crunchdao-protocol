use anchor_lang::prelude::*;

use crate::{
    constants::{ANCHOR_DISCRIMINATOR, COORDINATOR_CERTIFICATE_SEED, COORDINATOR_SEED},
    errors::ErrorCode,
    state::{Coordinator, CoordinatorCertificate, CoordinatorState},
};

#[derive(Accounts)]
pub struct SetCoordinatorCertificate<'info> {
    /// The coordinator owner who must sign
    #[account(mut)]
    pub signer: Signer<'info>,

    /// The coordinator account — must be owned by the signer and approved
    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.owner == signer.key() @ ErrorCode::OnlyCoordinatorOwnerCanSetCertificate,
        constraint = coordinator.state == CoordinatorState::Approved @ ErrorCode::OnlyApprovedCoordinatorsAllowed,
    )]
    pub coordinator: Account<'info, Coordinator>,

    /// The certificate account, derived from coordinator owner
    #[account(
        init_if_needed,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + CoordinatorCertificate::INIT_SPACE,
        seeds = [COORDINATOR_CERTIFICATE_SEED.as_bytes(), signer.key().as_ref()],
        bump,
    )]
    pub coordinator_certificate: Account<'info, CoordinatorCertificate>,

    pub system_program: Program<'info, System>,
}

pub fn set_coordinator_certificate(
    ctx: Context<SetCoordinatorCertificate>,
    cert_hash: [u8; 32],
    slot: u8,
) -> Result<()> {
    let cert = &mut ctx.accounts.coordinator_certificate;
    let clock = Clock::get()?;

    // Validate slot: 0 = primary, 1 = secondary
    require!(slot <= 1, ErrorCode::InvalidCertificateSlot);

    // Validate cert_hash is not all zeros
    require!(cert_hash != [0u8; 32], ErrorCode::InvalidCertificateHash);

    // Initialize coordinator field if first time
    if cert.coordinator == Pubkey::default() {
        cert.coordinator = ctx.accounts.signer.key();
        cert.bump = ctx.bumps.coordinator_certificate;
    }

    if slot == 0 {
        cert.cert_hash = cert_hash;
        cert.primary_updated_at = clock.unix_timestamp;
        msg!(
            "Primary certificate hash updated for coordinator {}",
            cert.coordinator
        );
    } else {
        cert.cert_hash_secondary = cert_hash;
        cert.secondary_updated_at = clock.unix_timestamp;
        msg!(
            "Secondary certificate hash updated for coordinator {}",
            cert.coordinator
        );
    }

    Ok(())
}
