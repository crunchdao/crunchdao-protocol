use {
    crate::{
        errors::ErrorCode,
        state::{PositionState, Target, TargetWithParameters},
        utils::UNLOCKING_DURATION,
    },
    anchor_lang::{
        prelude::{borsh::BorshSchema, ErrorCode as AnchorErrorCode, *},
        solana_program::system_instruction,
        Discriminator,
    },
    arrayref::array_ref,
    std::fmt::Debug,
};

// Intentionally make the buffer for positions bigger than it needs for migrations
pub const POSITION_BUFFER_SIZE: usize = 200;

/// The header of DynamicPositionArray
#[account(zero_copy)]
#[repr(C)]
pub struct PositionData {
    pub owner: Pubkey,
}

impl PositionData {
    pub const LEN: usize = 8 + 32;
}

/// This account stores a user's positions in a dynamic sized array.
/// Its first 40 bytes are `PositionData` (including discriminator) and the rest is a
/// variable-length slice of `[u8; POSITION_BUFFER_SIZE]`. Each element of the array can be
/// deserialized into an `Option<Position>`. The old invariant is maintained: For `i < next_index`,
/// `positions[i] == Some` For `i >= next_index`, `positions[i] == None`
/// Other invariants are that `data_len() == 40 + n * POSITION_BUFFER_SIZE` where n is an integer
/// and that `data_len() >= 40 + next_index * POSITION_BUFFER_SIZE`.
/// It stores account info to get access to the data and resize.
pub struct DynamicPositionArray<'a> {
    pub acc_info: AccountInfo<'a>,
}

impl<'a> DynamicPositionArray<'a> {
    /// Returns a mutable slice of the position buffers
    fn get_positions_slice(&self) -> Result<&mut [[u8; POSITION_BUFFER_SIZE]]> {
        let position_capacity = self.get_position_capacity();
        unsafe {
            Ok(std::slice::from_raw_parts_mut(
                self.acc_info.try_borrow_mut_data()?[PositionData::LEN..].as_mut_ptr()
                    as *mut [u8; POSITION_BUFFER_SIZE],
                position_capacity,
            ))
        }
    }

    fn data_len(&self) -> usize {
        self.acc_info.data_len()
    }

    pub fn load_init(account_loader: &AccountLoader<'a, PositionData>) -> Result<Self> {
        let acc_info = account_loader.to_account_info();
        if !acc_info.is_writable {
            return Err(AnchorErrorCode::AccountNotMutable.into());
        }

        {
            let data = acc_info.try_borrow_mut_data()?;

            // The discriminator should be zero, since we're initializing.
            let mut disc_bytes = [0u8; 8];
            disc_bytes.copy_from_slice(&data[..8]);
            let discriminator = u64::from_le_bytes(disc_bytes);
            if discriminator != 0 {
                return Err(AnchorErrorCode::AccountDiscriminatorAlreadySet.into());
            }
        }

        Ok(Self { acc_info })
    }

    pub fn load_mut(account_loader: &AccountLoader<'a, PositionData>) -> Result<Self> {
        let result = Self::load(account_loader)?;
        if !result.acc_info.is_writable {
            return Err(AnchorErrorCode::AccountNotMutable.into());
        }
        Ok(result)
    }

    pub fn load(account_loader: &AccountLoader<'a, PositionData>) -> Result<Self> {
        let acc_info = account_loader.to_account_info();

        {
            let data = acc_info.try_borrow_data()?;
            if data.len() < PositionData::DISCRIMINATOR.len() {
                return Err(AnchorErrorCode::AccountDiscriminatorNotFound.into());
            }

            let disc_bytes = array_ref![data, 0, 8];
            if disc_bytes != &PositionData::DISCRIMINATOR {
                return Err(AnchorErrorCode::AccountDiscriminatorMismatch.into());
            }
        }
        Ok(Self { acc_info })
    }

    pub fn adjust_rent_if_needed(&self, payer: &AccountInfo<'a>) -> Result<()> {
        let rent = Rent::get()?;
        let amount_required = rent.minimum_balance(self.data_len());
        let amount_to_transfer = amount_required.saturating_sub(self.acc_info.lamports());

        if amount_to_transfer > 0 {
            let transfer_instruction =
                system_instruction::transfer(payer.key, self.acc_info.key, amount_to_transfer);

            anchor_lang::solana_program::program::invoke(
                &transfer_instruction,
                &[payer.to_account_info(), self.acc_info.clone()],
            )?;
        }

        let amount_to_withdraw = self.acc_info.lamports().saturating_sub(amount_required);

        if amount_to_withdraw > 0 {
            **payer.try_borrow_mut_lamports()? += amount_to_withdraw;
            **self.acc_info.try_borrow_mut_lamports()? -= amount_to_withdraw;
        }
        Ok(())
    }

    pub fn owner(&self) -> Result<Pubkey> {
        let data = self.acc_info.try_borrow_data()?;
        Ok(Pubkey::from(*array_ref![data, 8, 32]))
    }

    pub fn set_owner(&self, owner: &Pubkey) -> Result<()> {
        let mut data = self.acc_info.try_borrow_mut_data()?;
        data[8..40].copy_from_slice(&owner.to_bytes());
        Ok(())
    }

    pub fn get_position_capacity(&self) -> usize {
        self.acc_info.data_len().saturating_sub(PositionData::LEN) / POSITION_BUFFER_SIZE
    }

    /// Finds first index available for a new position, increments the internal counter
    pub fn reserve_new_index(&mut self, next_index: &mut u8) -> Result<usize> {
        let position_capacity: usize = self.get_position_capacity();
        let res = usize::from(*next_index);
        *next_index = next_index
            .checked_add(1)
            .ok_or_else(|| error!(ErrorCode::TooManyPositions))?;

        if res == position_capacity {
            self.realloc(next_index)?;
        }
        Ok(res)
    }

    pub fn realloc(&mut self, next_index: &u8) -> Result<()> {
        self.acc_info.realloc(
            PositionData::LEN + usize::from(*next_index) * POSITION_BUFFER_SIZE,
            false,
        )?;
        Ok(())
    }

    // make_none keeps the array packed by moving the last active position forward and clearing the old last slot.
    pub fn make_none(&mut self, i: usize, next_index: &mut u8) -> Result<()> {
        if usize::from(*next_index) <= i {
            return Err(error!(ErrorCode::PositionOutOfBounds));
        }
        *next_index -= 1;
        let positions = self.get_positions_slice()?;
        positions[i] = positions[usize::from(*next_index)];
        None::<Option<Position>>.try_write(&mut positions[usize::from(*next_index)])
    }

    pub fn write_position(&mut self, i: usize, &position: &Position) -> Result<()> {
        let positions = self.get_positions_slice()?;
        Some(position).try_write(&mut positions[i])
    }

    pub fn read_position(&self, i: usize) -> Result<Option<Position>> {
        let positions = self.get_positions_slice()?;
        Option::<Position>::try_read(
            positions
                .get(i)
                .ok_or_else(|| error!(ErrorCode::PositionOutOfBounds))?,
        )
    }

    pub fn get_target_active_total(
        &self,
        target: &TargetWithParameters,
        current_epoch: u64,
    ) -> Result<u64> {
        let mut exposure: u64 = 0;
        for i in 0..self.get_position_capacity() {
            if let Some(position) = self.read_position(i)? {
                if position.target_with_parameters == *target
                    && !matches!(
                        position.get_current_position(current_epoch)?,
                        PositionState::UNLOCKED | PositionState::LOCKING | PositionState::UNLOCKING
                    )
                {
                    exposure = exposure
                        .checked_add(position.amount)
                        .ok_or_else(|| error!(ErrorCode::GenericOverflow))?;
                }
            }
        }
        Ok(exposure)
    }

    pub fn has_target_with_parameters_exposure(
        &self,
        target_with_parameters: TargetWithParameters,
    ) -> Result<bool> {
        for i in 0..self.get_position_capacity() {
            if let Some(position) = self.read_position(i)? {
                if position.target_with_parameters == target_with_parameters {
                    return Ok(true);
                }
            }
        }
        Ok(false)
    }

    pub fn get_target_exposure(&self, target: &Target, current_epoch: u64) -> Result<u64> {
        let mut exposure: u64 = 0;
        for i in 0..self.get_position_capacity() {
            if let Some(position) = self.read_position(i)? {
                if position.target_with_parameters.get_target() == *target
                    && position.get_current_position(current_epoch)? != PositionState::UNLOCKED
                {
                    exposure = exposure
                        .checked_add(position.amount)
                        .ok_or_else(|| error!(ErrorCode::GenericOverflow))?;
                }
            }
        }
        Ok(exposure)
    }

    pub fn get_total_exposure(&self, current_epoch: u64) -> Result<u64> {
        let mut exposure: u64 = 0;
        for i in 0..self.get_position_capacity() {
            if let Some(position) = self.read_position(i)? {
                if position.get_current_position(current_epoch)? != PositionState::UNLOCKED {
                    exposure = exposure
                        .checked_add(position.amount)
                        .ok_or_else(|| error!(ErrorCode::GenericOverflow))?;
                }
            }
        }
        Ok(exposure)
    }

    /// This function is used to reduce the number of positions in the array by merging equivalent
    /// positions. Sometimes some positions have the same `target_with_parameters`,
    /// `activation_epoch` and `unlocking_start`. These can obviously be merged, but this is not
    /// enough, for example if a user creates a position every epoch, the number of positions
    /// will grow linearly. The trick therefore is to merge positions that have an
    /// `activation_epoch` that's enough in the past that they were both active in the previous
    /// epoch and in the current epoch. However this trick only works if the user has claimed
    /// the rewards in coordinator pool, otherwise we potentially need to know how far in the past the
    /// position was created to compute the rewards. Therefore the `pool_authority` should
    /// ensure rewards have been claimed before allowing merging positions.
    /// This is enforced when calling merge_delegation_positions in the coordinator pool program.
    ///
    /// For Crunch the way we will actually be able to merge the postions will depend on the locking
    /// We do not have locking for voting positions so those can be merged as soon as they are equivalent.
    /// For coordinator pool positions we also not really have locking
    /// Only for the boost postions we will have some form of locking,
    /// will get back to this later when doing the boost locking implementation.
    pub fn merge_target_positions(
        &mut self,
        current_epoch: u64,
        next_index: &mut u8,
        target_with_parameters: TargetWithParameters,
    ) -> Result<()> {
        let mut i = usize::from(*next_index);
        while i >= 1 {
            i -= 1;
            if let Some(position) = self.read_position(i)? {
                if position.target_with_parameters == target_with_parameters {
                    if position.get_current_position(current_epoch)? == PositionState::UNLOCKED {
                        self.make_none(i, next_index)?;
                    } else {
                        for j in 0..i {
                            if let Some(mut other_position) = self.read_position(j)? {
                                if position.is_equivalent(&other_position, current_epoch) {
                                    self.make_none(i, next_index)?;
                                    other_position.amount = other_position
                                        .amount
                                        .checked_add(position.amount)
                                        .ok_or(ErrorCode::GenericOverflow)?;
                                    other_position.activation_epoch = std::cmp::min(
                                        other_position.activation_epoch,
                                        position.activation_epoch,
                                    ); // We keep the oldest activation epoch to keep information about
                                       // how long the user has been a staker
                                    self.write_position(j, &other_position)?;
                                    break;
                                }
                            }
                        }
                    }
                }
            }
        }
        Ok(())
    }

    /// Slash all positions matching the specified target
    ///
    /// Iterates through all positions and for each position targeting the given target:
    /// - Calculates slash amount: (amount * slash_ratio) / 1,000,000
    /// - Reduces position amount or deletes position if fully slashed
    pub fn slash_positions(
        &mut self,
        current_epoch: u64,
        next_index: &mut u8,
        target_with_parameters: &TargetWithParameters,
        slash_ratio: u64,
    ) -> Result<SlashedAmounts> {
        require!(slash_ratio <= 1_000_000, ErrorCode::InvalidSlashRatio);

        let mut locked_slashed: u64 = 0;
        let mut unlocking_slashed: u64 = 0;
        let mut preunlocking_slashed: u64 = 0;

        let mut i: usize = 0;
        while i < usize::from(*next_index) {
            let position = self.read_position(i)?;

            if let Some(position_data) = position {
                let prev_state = position_data.get_current_position(current_epoch - 1)?;
                let current_state = position_data.get_current_position(current_epoch)?;

                if position_data.target_with_parameters == *target_with_parameters
                    && (prev_state == PositionState::LOCKED
                        || prev_state == PositionState::PREUNLOCKING)
                {
                    let to_slash: u64 =
                        ((u128::from(position_data.amount) * u128::from(slash_ratio)) / 1_000_000)
                            .try_into()?;

                    match current_state {
                        PositionState::LOCKED => {
                            locked_slashed = locked_slashed
                                .checked_add(to_slash)
                                .ok_or(ErrorCode::GenericOverflow)?;
                        }
                        PositionState::UNLOCKING => {
                            unlocking_slashed = unlocking_slashed
                                .checked_add(to_slash)
                                .ok_or(ErrorCode::GenericOverflow)?;
                        }
                        PositionState::PREUNLOCKING => {
                            preunlocking_slashed = preunlocking_slashed
                                .checked_add(to_slash)
                                .ok_or(ErrorCode::GenericOverflow)?;
                        }
                        _ => {
                            //given the check on prev state this should never happen
                            return Err(error!(ErrorCode::InvalidPositionLockingState));
                        }
                    }

                    // position_data.amount >= to_slash since slash_ratio is between 0 and 1
                    if position_data.amount - to_slash == 0 {
                        self.make_none(i, next_index)?;
                        continue;
                    } else {
                        self.write_position(
                            i,
                            &Position {
                                amount: position_data
                                    .amount
                                    .checked_sub(to_slash)
                                    .ok_or(ErrorCode::InvalidSlashAmount)?,
                                target_with_parameters: position_data.target_with_parameters,
                                activation_epoch: position_data.activation_epoch,
                                unlocking_start: position_data.unlocking_start,
                            },
                        )?;
                    }
                }
            }
            i += 1;
        }
        let total_slashed = locked_slashed
            .checked_add(unlocking_slashed)
            .and_then(|v| v.checked_add(preunlocking_slashed))
            .ok_or_else(|| error!(ErrorCode::GenericOverflow))?;

        Ok(SlashedAmounts {
            total_slashed,
            locked_slashed,
            preunlocking_slashed,
        })
    }
}

pub struct SlashedAmounts {
    pub total_slashed: u64,
    pub locked_slashed: u64,
    pub preunlocking_slashed: u64,
}
pub struct DynamicPositionArrayAccount {
    pub key: Pubkey,
    pub lamports: u64,
    pub data: Vec<u8>,
}

impl Default for DynamicPositionArrayAccount {
    fn default() -> Self {
        let key = Pubkey::new_unique();
        let lamports = 0;
        let data = vec![0; 20040]; // Leave lots of space to test the realloc
        Self {
            key,
            lamports,
            data,
        }
    }
}

impl DynamicPositionArrayAccount {
    pub fn to_dynamic_position_array(&mut self) -> DynamicPositionArray {
        let acc_info = AccountInfo::new(
            &self.key,
            false,
            false,
            &mut self.lamports,
            &mut self.data,
            &self.key,
            false,
            0,
        );
        DynamicPositionArray { acc_info }
    }

    pub fn default_with_data(data: &[u8]) -> Self {
        let key = Pubkey::new_unique();
        let lamports = 0;
        Self {
            key,
            lamports,
            data: data.to_vec(),
        }
    }
}

pub trait TryBorsh {
    fn try_read(slice: &[u8]) -> Result<Self>
    where
        Self: std::marker::Sized;
    fn try_write(self, slice: &mut [u8]) -> Result<()>;
}

impl<T> TryBorsh for T
where
    T: AnchorDeserialize + AnchorSerialize,
{
    fn try_read(slice: &[u8]) -> Result<Self> {
        let mut slice_mut = slice;
        T::deserialize(&mut slice_mut).map_err(|_| error!(ErrorCode::PositionSerDe))
    }

    fn try_write(self, slice: &mut [u8]) -> Result<()> {
        let mut ptr = slice;
        self.serialize(&mut ptr)
            .map_err(|_| error!(ErrorCode::PositionSerDe))
    }
}

/// This represents a staking position, i.e. an amount that someone has staked to a particular
/// target. This is one of the core pieces of our staking design, and stores all
/// of the state related to a position The voting position is a position where the
/// target_with_parameters is VOTING
#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, BorshSchema, PartialEq, Eq)]
#[cfg_attr(test, derive(Hash))]
pub struct Position {
    pub amount: u64,
    pub activation_epoch: u64,
    pub unlocking_start: Option<u64>,
    pub target_with_parameters: TargetWithParameters,
}

impl Position {
    /// Managing the state of a position is tricky because we can only update the data when a user
    /// makes a transaction but many of the state transitions take effect later, e.g. at the
    /// next epoch boundary. In order to get the actual current state, we need the current
    /// epoch. This encapsulates that logic so that other parts of the code can use the actual
    /// state.
    pub fn get_current_position(&self, current_epoch: u64) -> Result<PositionState> {
        if current_epoch < self.activation_epoch {
            Ok(PositionState::LOCKING)
        } else {
            match self.unlocking_start {
                None => Ok(PositionState::LOCKED),
                Some(unlocking_start) => {
                    let has_activated: bool = self.activation_epoch <= current_epoch;
                    let unlock_started: bool = unlocking_start <= current_epoch;
                    let unlock_ended: bool = unlocking_start + UNLOCKING_DURATION <= current_epoch;

                    if has_activated && !unlock_started {
                        Ok(PositionState::PREUNLOCKING)
                    } else if unlock_started && !unlock_ended {
                        Ok(PositionState::UNLOCKING)
                    } else {
                        Ok(PositionState::UNLOCKED)
                    }
                }
            }
        }
    }

    /**
     * Two positions are equivalent if they have the same state for the current and previous
     * epoch. This is because we never check the state of a position for epochs further in
     * the past than 1 epoch. An exception to this rule is claiming rewards in integrity
     * pool, therefore `pool_authority` should ensure rewards have been claimed before
     * allowing merging positions.
     */
    pub fn is_equivalent(&self, other: &Position, current_epoch: u64) -> bool {
        self.get_current_position(current_epoch) == other.get_current_position(current_epoch)
            && self.get_current_position(current_epoch.saturating_sub(1))
                == other.get_current_position(current_epoch.saturating_sub(1))
            && self.target_with_parameters == other.target_with_parameters
    }

    pub fn is_voting(&self) -> bool {
        matches!(self.target_with_parameters, TargetWithParameters::Voting)
    }
}

#[cfg(test)]
mod tests {
    use {
        super::{DynamicPositionArray, PositionState},
        crate::state::staking_positions_dynamic::{
            DynamicPositionArrayAccount, Position, PositionData, TargetWithParameters, TryBorsh,
            POSITION_BUFFER_SIZE,
        },
        anchor_lang::prelude::*,
        quickcheck::{Arbitrary, Gen},
        quickcheck_macros::quickcheck,
        rand::Rng,
        std::collections::HashMap,
    };

    #[test]
    fn test_position_state() {
        let position = Position {
            activation_epoch: 5,
            unlocking_start: None,
            target_with_parameters: TargetWithParameters::CoordinatorPool {
                coordinator: Pubkey::new_unique(),
            },
            amount: 100,
        };
        assert!(position.get_current_position(4).unwrap() == PositionState::LOCKING);
        assert!(position.get_current_position(5).unwrap() == PositionState::LOCKED);

        let position = Position {
            activation_epoch: 2,
            unlocking_start: Some(3),
            target_with_parameters: TargetWithParameters::CoordinatorPool {
                coordinator: Pubkey::new_unique(),
            },
            amount: 100,
        };
        assert!(position.get_current_position(2).unwrap() == PositionState::PREUNLOCKING);
        assert!(position.get_current_position(3).unwrap() == PositionState::UNLOCKING);
        assert!(position.get_current_position(4).unwrap() == PositionState::UNLOCKED);
    }

    #[test]
    #[allow(deprecated)]
    fn test_serialized_size() {
        assert_eq!(std::mem::size_of::<PositionData>(), 32);
        assert_eq!(PositionData::LEN, 8 + 32);
        // Checks that the position struct fits in the individual position buffer
        assert!(
            anchor_lang::solana_program::borsh::get_packed_len::<Option<Position>>()
                < POSITION_BUFFER_SIZE
        );
    }

    #[test]
    fn test_none_is_zero() {
        // Checks that it's fine to initialize a position buffer with zeros
        let buffer = [0u8; POSITION_BUFFER_SIZE];
        assert!(Option::<Position>::try_read(&buffer).unwrap().is_none());
    }

    #[test]
    fn test_has_target_with_parameters_exposure() {
        let mut fixture = DynamicPositionArrayAccount::default();
        let mut position_data = fixture.to_dynamic_position_array();
        let position = Position {
            activation_epoch: 8,
            unlocking_start: Some(12),
            target_with_parameters: TargetWithParameters::Voting,
            amount: 10,
        };
        let target_with_parameters = TargetWithParameters::CoordinatorPool {
            coordinator: Pubkey::new_unique(),
        };
        let position_2 = Position {
            activation_epoch: 4,
            unlocking_start: Some(6),
            target_with_parameters,
            amount: 20,
        };
        position_data.write_position(0, &position).unwrap();
        position_data.write_position(1, &position_2).unwrap();
        assert!(position_data
            .has_target_with_parameters_exposure(TargetWithParameters::Voting)
            .unwrap());
        assert!(position_data
            .has_target_with_parameters_exposure(target_with_parameters)
            .unwrap());
        assert!(!position_data
            .has_target_with_parameters_exposure(TargetWithParameters::CoordinatorPool {
                coordinator: Pubkey::new_unique(),
            })
            .unwrap());
    }

    // A vector of DataOperation will be tested on both our struct and on a HashSet
    #[derive(Clone, Debug)]
    enum DataOperation {
        Add(Position),
        Modify(Position),
        Delete,
    }

    /// Boiler plate to generate random instances
    /// We use small numbers to increase the chance that current_epoch will be equal to
    /// activation_epoch or unlocking_start

    impl Arbitrary for Position {
        fn arbitrary(g: &mut Gen) -> Self {
            let activation_epoch = u64::arbitrary(g) % 4;

            Position {
                activation_epoch,
                unlocking_start: Option::<u64>::arbitrary(g)
                    .map(|x| activation_epoch + 1 + (x % 4)),
                target_with_parameters: TargetWithParameters::arbitrary(g),
                amount: u32::arbitrary(g) as u64, // We use u32 to avoid u64 overflow
            }
        }
    }

    const FIRST_COORDINATOR: Pubkey = pubkey!("11111111111111111111111111111111");
    const SECOND_COORDINATOR: Pubkey = pubkey!("1tJ93RwaVfE1PEMxd5rpZZuPtLCwbEaDCrNBhAy8Cw");
    impl Arbitrary for TargetWithParameters {
        fn arbitrary(g: &mut Gen) -> Self {
            if bool::arbitrary(g) {
                if bool::arbitrary(g) {
                    TargetWithParameters::CoordinatorPool {
                        coordinator: FIRST_COORDINATOR,
                    }
                } else {
                    TargetWithParameters::CoordinatorPool {
                        coordinator: SECOND_COORDINATOR,
                    }
                }
            } else {
                TargetWithParameters::Voting
            }
        }
    }
    impl Arbitrary for DataOperation {
        fn arbitrary(g: &mut Gen) -> Self {
            let sample = u8::arbitrary(g);
            match sample % 3 {
                0 => DataOperation::Add(Position::arbitrary(g)),
                1 => DataOperation::Modify(Position::arbitrary(g)),
                2 => DataOperation::Delete,
                _ => panic!(),
            }
        }
    }

    impl<'a> DynamicPositionArray<'a> {
        fn to_hash_map(&self, next_index: u8) -> HashMap<Position, u64> {
            let mut res: HashMap<Position, u64> = HashMap::<Position, u64>::new();
            for i in 0..next_index {
                if let Some(position) = self.read_position(i as usize).unwrap() {
                    res.entry(position).and_modify(|e| *e += 1).or_insert(1);
                } else {
                    panic!()
                }
            }

            for i in next_index..(self.get_position_capacity() as u8) {
                assert_eq!(
                    Option::<Position>::None,
                    self.read_position(i as usize).unwrap()
                )
            }
            res
        }
    }

    fn remove_from_map(map: &mut HashMap<Position, u64>, position: &Position) {
        let value = map.get_mut(position).unwrap();
        *value -= 1;
        if *value == 0 {
            map.remove(position);
        }
    }

    #[quickcheck]
    fn prop(input: Vec<DataOperation>) -> bool {
        let mut fixture = DynamicPositionArrayAccount::default();
        let mut position_data = fixture.to_dynamic_position_array();
        let mut next_index: u8 = 0;
        let mut map: HashMap<Position, u64> = HashMap::<Position, u64>::new();
        let mut rng = rand::thread_rng();
        for op in input {
            match op {
                DataOperation::Add(position) => {
                    map.entry(position).and_modify(|e| *e += 1).or_insert(1);
                    let i = position_data.reserve_new_index(&mut next_index).unwrap();
                    position_data.write_position(i, &position).unwrap();
                }
                DataOperation::Modify(position) => {
                    if next_index != 0 {
                        let i: usize = rng.gen_range(0..(next_index as usize));
                        let current_position = position_data.read_position(i).unwrap().unwrap();
                        position_data.write_position(i, &position).unwrap();
                        map.entry(position).and_modify(|e| *e += 1).or_insert(1);
                        remove_from_map(&mut map, &current_position)
                    } else {
                        assert!(map.is_empty());
                    }
                }
                DataOperation::Delete => {
                    if next_index != 0 {
                        let i: usize = rng.gen_range(0..(next_index as usize));
                        let current_position = position_data.read_position(i).unwrap().unwrap();
                        position_data.make_none(i, &mut next_index).unwrap();
                        remove_from_map(&mut map, &current_position)
                    } else {
                        assert!(map.is_empty());
                    }
                }
            }

            if map != position_data.to_hash_map(next_index) {
                return false;
            };
        }
        map == position_data.to_hash_map(next_index)
    }

    /* fn optimize_positions(positions: Vec<Position>, epoch: u8) -> bool {
        let epoch = (epoch % 8) as u64;
        let mut fixture = DynamicPositionArrayAccount::default();
        let mut dynamic_position_array = fixture.to_dynamic_position_array();
        let mut next_index: u8 = 0;

        let mut pre_position_buckets: HashMap<
            (TargetWithParameters, PositionState, PositionState),
            u64,
        > = HashMap::new();
        for &position in positions.iter() {
            let current_state = position.get_current_position(epoch).unwrap();
            let previous_state = position
                .get_current_position(epoch.saturating_sub(1))
                .unwrap();

            if current_state != PositionState::ACTIVE {
                pre_position_buckets
                    .entry((
                        position.target_with_parameters,
                        previous_state,
                        current_state,
                    ))
                    .and_modify(|e| *e += position.amount)
                    .or_insert(position.amount);
            }

            let index = dynamic_position_array
                .reserve_new_index(&mut next_index)
                .unwrap();
            dynamic_position_array
                .write_position(index, &position)
                .unwrap();
        }

        dynamic_position_array
            .merge_target_positions(
                epoch,
                &mut next_index,
                TargetWithParameters::CoordinatorPool {
                    coordinator: FIRST_COORDINATOR,
                },
            )
            .unwrap();
        dynamic_position_array
            .merge_target_positions(epoch, &mut next_index, TargetWithParameters::Voting)
            .unwrap();
        dynamic_position_array
            .merge_target_positions(
                epoch,
                &mut next_index,
                TargetWithParameters::CoordinatorPool {
                    coordinator: SECOND_COORDINATOR,
                },
            )
            .unwrap();

        let mut hash_set: HashSet<(TargetWithParameters, PositionState, PositionState)> =
            HashSet::new();
        let mut post_position_buckets: HashMap<
            (TargetWithParameters, PositionState, PositionState),
            u64,
        > = HashMap::new();
        for i in 0..next_index {
            if let Some(position) = dynamic_position_array.read_position(i as usize).unwrap() {
                let current_state = position.get_current_position(epoch).unwrap();
                let previous_state = position
                    .get_current_position(epoch.saturating_sub(1))
                    .unwrap();

                if hash_set.contains(&(
                    position.target_with_parameters,
                    previous_state,
                    current_state,
                )) {
                    return false; // we should not have have two positions that are equivalent after
                                  // merging
                }
                hash_set.insert((
                    position.target_with_parameters,
                    previous_state,
                    current_state,
                ));

                post_position_buckets
                    .entry((
                        position.target_with_parameters,
                        previous_state,
                        current_state,
                    ))
                    .and_modify(|e| *e += position.amount)
                    .or_insert(position.amount);
            }
        }

        if pre_position_buckets != post_position_buckets {
            return false;
        }

        true
    }*/
}
