use {
    anchor_lang::prelude::{borsh::BorshSchema, *},
    std::fmt::{self, Debug},
};

#[repr(u8)]
#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum PositionState {
    LOCKING,
    LOCKED,
    PREUNLOCKING, // Waiting for the cooldown period to begin after undelegation.
    UNLOCKING,    // Currently in the cooldown period before stake can be withdrawn.
    UNLOCKED,     // Cooldown complete; stake is now withdrawable.
}

impl std::fmt::Display for PositionState {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{self:?}")
    }
}

#[derive(
    AnchorSerialize, AnchorDeserialize, InitSpace, Debug, Clone, Copy, BorshSchema, PartialEq, Eq,
)]
#[cfg_attr(test, derive(Hash))]
pub enum Target {
    Voting,
    Coordinator,
}

#[derive(
    AnchorSerialize, AnchorDeserialize, InitSpace, Debug, Clone, Copy, BorshSchema, PartialEq, Eq,
)]
#[cfg_attr(test, derive(Hash))]
pub enum TargetWithParameters {
    CoordinatorPool {
        #[allow(dead_code)] //this attribute is used from other crates, so it is not really unused
        coordinator: Pubkey,
    },
    Voting,
}

impl TargetWithParameters {
    pub fn get_target(&self) -> Target {
        match *self {
            TargetWithParameters::CoordinatorPool { .. } => Target::Coordinator,
            TargetWithParameters::Voting => Target::Voting,
        }
    }
}
