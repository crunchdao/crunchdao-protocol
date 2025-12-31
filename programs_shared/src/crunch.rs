use anchor_lang::prelude::*;
use std::result::Result as StdResult;

#[derive(InitSpace, AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq, Copy)]
pub enum CrunchState {
    Created,
    Started,
    Ended,
    MarginPaidout,
    Drained,
}

#[error_code]
pub enum CrunchStateError {
    #[msg("Invalid crunch state")]
    InvalidCrunchState,
}

impl TryFrom<u8> for CrunchState {
    type Error = CrunchStateError;

    fn try_from(value: u8) -> StdResult<Self, Self::Error> {
        match value {
            0 => Ok(CrunchState::Created),
            1 => Ok(CrunchState::Started),
            2 => Ok(CrunchState::Ended),
            3 => Ok(CrunchState::MarginPaidout),
            4 => Ok(CrunchState::Drained),
            _ => Err(CrunchStateError::InvalidCrunchState),
        }
    }
}
