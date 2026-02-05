use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct CoordinatorCertificate {
    /// The coordinator's wallet (owner)
    pub coordinator: Pubkey,
    /// SHA-256 hash of the primary certificate's DER-encoded public key
    pub cert_hash: [u8; 32],
    /// SHA-256 hash of the secondary certificate (for rotation). All zeros if not set.
    pub cert_hash_secondary: [u8; 32],
    /// Timestamp when the primary cert was last updated
    pub primary_updated_at: i64,
    /// Timestamp when the secondary cert was last updated
    pub secondary_updated_at: i64,
    /// PDA bump
    pub bump: u8,
}
