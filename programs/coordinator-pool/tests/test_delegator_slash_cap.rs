/// Tests for AUDIT-10: protocol-level max delegator slash ratio enforcement.
///
/// The create_slash_event instruction handler enforces:
///   delegate_slash_ratio <= pool_config.max_delegator_slash_ratio
///
/// The update_max_delegator_slash_ratio instruction handler enforces:
///   max_delegator_slash_ratio <= 1_000_000 (100%)
///
/// Since these are Anchor instruction-level checks that require full account
/// contexts, we test the validation logic directly here by replicating the
/// boundary checks against the protocol constants and representative configs.
use coordinator_pool::constants::MAX_DELEGATOR_SLASH_RATIO;

/// Replicates the validation in create_slash_event:
///   slash_ratio <= 1_000_000
///   delegate_slash_ratio <= 1_000_000
///   delegate_slash_ratio <= max_delegator_slash_ratio
fn validate_create_slash_event(
    slash_ratio: u64,
    delegate_slash_ratio: u64,
    max_delegator_slash_ratio: u64,
) -> Result<(), &'static str> {
    if slash_ratio > 1_000_000 {
        return Err("InvalidSlashRatio");
    }
    if delegate_slash_ratio > 1_000_000 {
        return Err("InvalidSlashRatio");
    }
    if delegate_slash_ratio > max_delegator_slash_ratio {
        return Err("DelegatorSlashRatioExceedsProtocolMax");
    }
    Ok(())
}

/// Replicates the validation in update_max_delegator_slash_ratio:
///   max_delegator_slash_ratio <= 1_000_000
fn validate_update_max_delegator_slash_ratio(
    max_delegator_slash_ratio: u64,
) -> Result<(), &'static str> {
    if max_delegator_slash_ratio > 1_000_000 {
        return Err("InvalidMaxDelegatorSlashRatio");
    }
    Ok(())
}

/// Replicates the validation in initialize_pool:
///   max_delegator_slash_ratio <= 1_000_000
fn validate_initialize_pool_slash_ratio(
    max_delegator_slash_ratio: u64,
) -> Result<(), &'static str> {
    if max_delegator_slash_ratio > 1_000_000 {
        return Err("InvalidMaxDelegatorSlashRatio");
    }
    Ok(())
}

// ============================================================================
// Constant sanity checks
// ============================================================================

#[test]
fn max_delegator_slash_ratio_constant_is_30_percent() {
    // 300_000 out of 1_000_000 = 30%
    assert_eq!(MAX_DELEGATOR_SLASH_RATIO, 300_000);
}

#[test]
fn max_delegator_slash_ratio_constant_does_not_exceed_100_percent() {
    assert!(MAX_DELEGATOR_SLASH_RATIO <= 1_000_000);
}

// ============================================================================
// create_slash_event: delegate_slash_ratio enforcement
// ============================================================================

#[test]
fn create_slash_event_rejects_delegate_ratio_exceeding_protocol_max() {
    // With default 30% cap, a 31% delegator slash should be rejected
    let result = validate_create_slash_event(
        500_000, // 50% self-stake slash (allowed)
        310_000, // 31% delegator slash (exceeds 30% cap)
        MAX_DELEGATOR_SLASH_RATIO,
    );
    assert_eq!(result, Err("DelegatorSlashRatioExceedsProtocolMax"));
}

#[test]
fn create_slash_event_accepts_delegate_ratio_at_exact_protocol_max() {
    // Exactly at the 30% cap should succeed
    let result = validate_create_slash_event(
        500_000,                  // 50% self-stake slash
        MAX_DELEGATOR_SLASH_RATIO, // exactly 30%
        MAX_DELEGATOR_SLASH_RATIO,
    );
    assert!(result.is_ok());
}

#[test]
fn create_slash_event_accepts_delegate_ratio_below_protocol_max() {
    // Below the 30% cap should succeed
    let result = validate_create_slash_event(
        500_000, // 50% self-stake slash
        100_000, // 10% delegator slash
        MAX_DELEGATOR_SLASH_RATIO,
    );
    assert!(result.is_ok());
}

#[test]
fn create_slash_event_accepts_zero_delegate_ratio() {
    // Zero delegator slash (negligence tier) should succeed
    let result = validate_create_slash_event(
        50_000, // 5% self-stake slash
        0,      // 0% delegator slash
        MAX_DELEGATOR_SLASH_RATIO,
    );
    assert!(result.is_ok());
}

#[test]
fn create_slash_event_rejects_delegate_ratio_at_100_percent_with_default_cap() {
    // 100% delegator slash should be rejected with the 30% cap
    let result = validate_create_slash_event(
        1_000_000, // 100% self-stake slash (fraud tier)
        1_000_000, // 100% delegator slash (exceeds any spec tier)
        MAX_DELEGATOR_SLASH_RATIO,
    );
    assert_eq!(result, Err("DelegatorSlashRatioExceedsProtocolMax"));
}

#[test]
fn create_slash_event_allows_100_percent_self_stake_with_capped_delegator() {
    // Fraud tier: 100% self-stake + 30% delegator should work
    let result = validate_create_slash_event(
        1_000_000,                 // 100% self-stake slash
        MAX_DELEGATOR_SLASH_RATIO, // 30% delegator slash
        MAX_DELEGATOR_SLASH_RATIO,
    );
    assert!(result.is_ok());
}

#[test]
fn create_slash_event_rejects_self_stake_exceeding_100_percent() {
    // Self-stake above 100% should be rejected regardless of delegator ratio
    let result = validate_create_slash_event(
        1_000_001, // > 100%
        0,
        MAX_DELEGATOR_SLASH_RATIO,
    );
    assert_eq!(result, Err("InvalidSlashRatio"));
}

#[test]
fn create_slash_event_rejects_delegate_ratio_exceeding_100_percent() {
    // Delegator ratio above 100% should be rejected even before the cap check
    let result = validate_create_slash_event(
        500_000,
        1_000_001, // > 100%
        1_000_000, // even with 100% cap, still invalid
    );
    assert_eq!(result, Err("InvalidSlashRatio"));
}

// ============================================================================
// create_slash_event: with custom (governance-updated) cap
// ============================================================================

#[test]
fn create_slash_event_respects_governance_lowered_cap() {
    // If governance lowers the cap to 10%, a 15% delegator slash should fail
    let lowered_cap = 100_000; // 10%
    let result = validate_create_slash_event(
        500_000, // 50% self-stake
        150_000, // 15% delegator (exceeds lowered 10% cap)
        lowered_cap,
    );
    assert_eq!(result, Err("DelegatorSlashRatioExceedsProtocolMax"));
}

#[test]
fn create_slash_event_respects_governance_raised_cap() {
    // If governance raises the cap to 50%, a 45% delegator slash should succeed
    let raised_cap = 500_000; // 50%
    let result = validate_create_slash_event(
        500_000, // 50% self-stake
        450_000, // 45% delegator (within raised 50% cap)
        raised_cap,
    );
    assert!(result.is_ok());
}

// ============================================================================
// create_slash_event: tokenomics tier boundary tests
// ============================================================================

#[test]
fn create_slash_event_negligence_tier_within_cap() {
    // Negligence: 5% self, 0% delegator
    let result = validate_create_slash_event(50_000, 0, MAX_DELEGATOR_SLASH_RATIO);
    assert!(result.is_ok());
}

#[test]
fn create_slash_event_misconduct_tier_max_within_cap() {
    // Misconduct max: 20% self, 5% delegator
    let result = validate_create_slash_event(200_000, 50_000, MAX_DELEGATOR_SLASH_RATIO);
    assert!(result.is_ok());
}

#[test]
fn create_slash_event_fraud_tier_max_within_cap() {
    // Fraud max: 100% self, 30% delegator (exactly at cap)
    let result = validate_create_slash_event(1_000_000, 300_000, MAX_DELEGATOR_SLASH_RATIO);
    assert!(result.is_ok());
}

#[test]
fn create_slash_event_collusion_tier_within_cap() {
    // Collusion: 50% self, 10% delegator
    let result = validate_create_slash_event(500_000, 100_000, MAX_DELEGATOR_SLASH_RATIO);
    assert!(result.is_ok());
}

#[test]
fn create_slash_event_governance_manipulation_tier_within_cap() {
    // Governance manipulation: 30% self, 15% delegator
    let result = validate_create_slash_event(300_000, 150_000, MAX_DELEGATOR_SLASH_RATIO);
    assert!(result.is_ok());
}

#[test]
fn create_slash_event_usdc_fraud_tier_max_within_cap() {
    // USDC fraud max: 50% self, 20% delegator
    let result = validate_create_slash_event(500_000, 200_000, MAX_DELEGATOR_SLASH_RATIO);
    assert!(result.is_ok());
}

#[test]
fn create_slash_event_key_compromise_tier_within_cap() {
    // Key compromise: 50% self, 0% delegator
    let result = validate_create_slash_event(500_000, 0, MAX_DELEGATOR_SLASH_RATIO);
    assert!(result.is_ok());
}

// ============================================================================
// update_max_delegator_slash_ratio: boundary validation
// ============================================================================

#[test]
fn update_max_delegator_slash_ratio_accepts_zero() {
    // Governance could disable delegator slashing entirely
    assert!(validate_update_max_delegator_slash_ratio(0).is_ok());
}

#[test]
fn update_max_delegator_slash_ratio_accepts_at_100_percent() {
    // Boundary: exactly 100% should be valid
    assert!(validate_update_max_delegator_slash_ratio(1_000_000).is_ok());
}

#[test]
fn update_max_delegator_slash_ratio_rejects_above_100_percent() {
    // Boundary: 100% + 1 should be rejected
    let result = validate_update_max_delegator_slash_ratio(1_000_001);
    assert_eq!(result, Err("InvalidMaxDelegatorSlashRatio"));
}

#[test]
fn update_max_delegator_slash_ratio_rejects_u64_max() {
    let result = validate_update_max_delegator_slash_ratio(u64::MAX);
    assert_eq!(result, Err("InvalidMaxDelegatorSlashRatio"));
}

#[test]
fn update_max_delegator_slash_ratio_accepts_default_value() {
    // The recommended default (30%) should always be valid
    assert!(validate_update_max_delegator_slash_ratio(MAX_DELEGATOR_SLASH_RATIO).is_ok());
}

// ============================================================================
// initialize_pool: max_delegator_slash_ratio validation
// ============================================================================

#[test]
fn initialize_pool_accepts_default_slash_ratio() {
    assert!(validate_initialize_pool_slash_ratio(MAX_DELEGATOR_SLASH_RATIO).is_ok());
}

#[test]
fn initialize_pool_accepts_100_percent_slash_ratio() {
    assert!(validate_initialize_pool_slash_ratio(1_000_000).is_ok());
}

#[test]
fn initialize_pool_rejects_above_100_percent_slash_ratio() {
    let result = validate_initialize_pool_slash_ratio(1_000_001);
    assert_eq!(result, Err("InvalidMaxDelegatorSlashRatio"));
}

#[test]
fn initialize_pool_rejects_u64_max_slash_ratio() {
    let result = validate_initialize_pool_slash_ratio(u64::MAX);
    assert_eq!(result, Err("InvalidMaxDelegatorSlashRatio"));
}
