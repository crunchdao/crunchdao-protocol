use crate::utils::types::FRAC_64_MULTIPLIER_U128;

#[inline]
pub fn ratio_scaled(numer: u64, denom: u64) -> u64 {
    if denom == 0 {
        return 0;
    }
    // (numer * SCALE) / denom, all in u128 to avoid overflow
    let n = (numer as u128)
        .checked_mul(FRAC_64_MULTIPLIER_U128)
        .unwrap_or(u128::MAX);
    (n / (denom as u128)) as u64
}
