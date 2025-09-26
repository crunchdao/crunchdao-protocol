use anchor_lang::prelude::*;              // already gives you Pubkey and Anchor macros
use anchor_lang::prelude::borsh::BorshSchema; // for BorshSchema derive macro         
use anchor_lang::{AnchorSerialize, AnchorDeserialize}; // bring traits into scope

pub struct DynamicStakingPoolPositionArray<'a> {
    pub acc_info: AccountInfo<'a>,
}


/// This represents a staking position on the coordinator pool, i.e. an amount that someone has staked to a particular
/// coordinator. 
#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, BorshSchema, PartialEq, Eq)]
#[cfg_attr(test, derive(Hash))]
pub struct StakingPoolPosition {
    pub staking_account_key:    Pubkey,
    pub shares:                 u64,
    pub crnch_staked:           u64,
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use anchor_lang::prelude::Pubkey;

    #[test]
    fn test_staking_pool_position_serialization() {
        let position = StakingPoolPosition {
            staking_account_key: Pubkey::new_unique(),
            shares: 100,
            crnch_staked: 5,
        };
        let mut serialized: Vec<u8> = Vec::new();
        position.serialize(&mut serialized);

        let deserialized = StakingPoolPosition::try_from_slice(&serialized).unwrap();

        assert_eq!(position, deserialized);
    }
}