use anchor_lang::prelude::*;

// Use coordinator program ID since the shared structs (Coordinator, Checkpoint)
// conceptually belong to the coordinator program's state
// The #[account] macro requires crate::ID to exist for discriminators
declare_id!("CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN");

pub const CRUNCH_DISCRIMINATOR: [u8; 8] = [93, 242, 143, 57, 202, 120, 98, 39];

pub mod checkpoint;
pub mod constants;
pub mod coordinator;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_crunch_discriminator_is_correct() {
        let hash = anchor_lang::solana_program::hash::hash(b"account:Crunch");
        let bytes = hash.to_bytes();
        let expected = [
            bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5], bytes[6], bytes[7],
        ];

        assert_eq!(
            CRUNCH_DISCRIMINATOR, expected,
            "CRUNCH_DISCRIMINATOR constant does not match calculated discriminator"
        );
    }
}
