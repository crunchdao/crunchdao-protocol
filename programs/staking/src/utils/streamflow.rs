use anchor_lang::prelude::Pubkey;
use thiserror::Error;

#[repr(C)]
#[derive(Clone, Copy)]
pub struct StreamflowDataRaw {
    pub magic: [u8; 8],
    pub version: u8,
    pub created_at: [u8; 8],
    pub withdrawn_amount: [u8; 8],
    pub canceled_at: [u8; 8],
    pub end_time: [u8; 8],
    pub last_withdrawn_at: [u8; 8],
    pub sender: Pubkey,
    pub sender_tokens: Pubkey,
    pub recipient: Pubkey,
    pub recipient_tokens: Pubkey,
    pub mint: Pubkey,
    pub escrow_tokens: Pubkey,
    pub streamflow_treasury: Pubkey,
    pub streamflow_treasury_tokens: Pubkey,
    pub streamflow_fee_total: [u8; 8],
    pub streamflow_fee_withdrawn: [u8; 8],
    pub streamflow_fee_percent: [u8; 4],
    pub partner: Pubkey,
    pub partner_tokens: Pubkey,
    pub partner_fee_total: [u8; 8],
    pub partner_fee_withdrawn: [u8; 8],
    pub partner_fee_percent: [u8; 4],
    pub start_time: [u8; 8],
    pub net_amount_deposited: [u8; 8],
    pub period: [u8; 8],
    pub amount_per_period: [u8; 8],
    pub cliff: [u8; 8],
    pub cliff_amount: [u8; 8],
    pub cancelable_by_sender: u8,
    pub cancelable_by_recipient: u8,
    pub automatic_withdrawal: u8,
    pub transferable_by_sender: u8,
    pub transferable_by_recipient: u8,
    pub can_topup: u8,
    pub stream_name: [u8; 64],
    pub withdraw_frequency: [u8; 8],
    pub ghost: [u8; 4],
    pub pausable: u8,
    pub can_update_rate: u8,
    pub create_stream_params_padding_length: [u8; 4],
    pub create_params_padding: [u8; 126],
    pub closed: u8,
    pub current_pause_start: [u8; 8],
    pub pause_cumulative: [u8; 8],
    pub last_rate_change_time: [u8; 8],
    pub funds_unlocked_at_last_rate_change: [u8; 8],
}

pub const STREAMFLOW_DATA_LEN: usize = core::mem::size_of::<StreamflowDataRaw>();

pub struct StreamflowData {
    pub magic: u64,
    pub version: u8,
    pub created_at: u64,
    pub withdrawn_amount: u64,
    pub canceled_at: u64,
    pub end_time: u64,
    pub last_withdrawn_at: u64,
    pub sender: Pubkey,
    pub sender_tokens: Pubkey,
    pub recipient: Pubkey,
    pub recipient_tokens: Pubkey,
    pub mint: Pubkey,
    pub escrow_tokens: Pubkey,
    pub streamflow_treasury: Pubkey,
    pub streamflow_treasury_tokens: Pubkey,
    pub streamflow_fee_total: u64,
    pub streamflow_fee_withdrawn: u64,
    pub streamflow_fee_percent: f32,
    pub partner: Pubkey,
    pub partner_tokens: Option<Pubkey>,
    pub partner_fee_total: u64,
    pub partner_fee_withdrawn: u64,
    pub partner_fee_percent: f32,
    pub start_time: u64,
    pub net_amount_deposited: u64,
    pub period: u64,
    pub amount_per_period: u64,
    pub cliff: u64,
    pub cliff_amount: u64,
    pub cancelable_by_sender: bool,
    pub cancelable_by_recipient: bool,
    pub automatic_withdrawal: bool,
    pub transferable_by_sender: bool,
    pub transferable_by_recipient: bool,
    pub can_topup: bool,
    pub stream_name: String,
    pub withdraw_frequency: u64,
    pub pausable: bool,
    pub can_update_rate: bool,
    pub closed: bool,
    pub current_pause_start: u64,
    pub pause_cumulative: u64,
    pub last_rate_change_time: u64,
    pub funds_unlocked_at_last_rate_change: u64,
}

#[derive(Error, Debug)]
pub enum StreamflowDecodeError {
    #[error("account data too small: expected {expected}, got {actual}")]
    AccountTooSmall { expected: usize, actual: usize },
    #[error("account data not UTF-8: {0}")]
    InvalidUtf8(#[from] std::string::FromUtf8Error),
}

impl StreamflowDataRaw {
    pub fn unpack(data: &[u8]) -> Result<StreamflowData, StreamflowDecodeError> {
        if data.len() < STREAMFLOW_DATA_LEN {
            return Err(StreamflowDecodeError::AccountTooSmall {
                expected: STREAMFLOW_DATA_LEN,
                actual: data.len(),
            });
        }

        // SAFETY: StreamMetadataRaw is a POD struct composed of byte arrays and Pubkeys
        let raw = unsafe { &*(data.as_ptr() as *const StreamflowDataRaw) };

        let stream_name = {
            let raw_name = String::from_utf8(raw.stream_name.to_vec())?;
            raw_name.trim_end_matches('\0').to_string()
        };

        Ok(StreamflowData {
            magic: u64::from_le_bytes(raw.magic),
            version: raw.version,
            created_at: u64::from_le_bytes(raw.created_at),
            withdrawn_amount: u64::from_le_bytes(raw.withdrawn_amount),
            canceled_at: u64::from_le_bytes(raw.canceled_at),
            end_time: u64::from_le_bytes(raw.end_time),
            last_withdrawn_at: u64::from_le_bytes(raw.last_withdrawn_at),
            sender: raw.sender,
            sender_tokens: raw.sender_tokens,
            recipient: raw.recipient,
            recipient_tokens: raw.recipient_tokens,
            mint: raw.mint,
            escrow_tokens: raw.escrow_tokens,
            streamflow_treasury: raw.streamflow_treasury,
            streamflow_treasury_tokens: raw.streamflow_treasury_tokens,
            streamflow_fee_total: u64::from_le_bytes(raw.streamflow_fee_total),
            streamflow_fee_withdrawn: u64::from_le_bytes(raw.streamflow_fee_withdrawn),
            streamflow_fee_percent: f32::from_le_bytes(raw.streamflow_fee_percent),
            partner: raw.partner,
            partner_tokens: to_option_pubkey(raw.partner_tokens),
            partner_fee_total: u64::from_le_bytes(raw.partner_fee_total),
            partner_fee_withdrawn: u64::from_le_bytes(raw.partner_fee_withdrawn),
            partner_fee_percent: f32::from_le_bytes(raw.partner_fee_percent),
            start_time: u64::from_le_bytes(raw.start_time),
            net_amount_deposited: u64::from_le_bytes(raw.net_amount_deposited),
            period: u64::from_le_bytes(raw.period),
            amount_per_period: u64::from_le_bytes(raw.amount_per_period),
            cliff: u64::from_le_bytes(raw.cliff),
            cliff_amount: u64::from_le_bytes(raw.cliff_amount),
            cancelable_by_sender: raw.cancelable_by_sender != 0,
            cancelable_by_recipient: raw.cancelable_by_recipient != 0,
            automatic_withdrawal: raw.automatic_withdrawal != 0,
            transferable_by_sender: raw.transferable_by_sender != 0,
            transferable_by_recipient: raw.transferable_by_recipient != 0,
            can_topup: raw.can_topup != 0,
            stream_name,
            withdraw_frequency: u64::from_le_bytes(raw.withdraw_frequency),
            pausable: raw.pausable != 0,
            can_update_rate: raw.can_update_rate != 0,
            closed: raw.closed != 0,
            current_pause_start: u64::from_le_bytes(raw.current_pause_start),
            pause_cumulative: u64::from_le_bytes(raw.pause_cumulative),
            last_rate_change_time: u64::from_le_bytes(raw.last_rate_change_time),
            funds_unlocked_at_last_rate_change: u64::from_le_bytes(
                raw.funds_unlocked_at_last_rate_change,
            ),
        })
    }
}

fn to_option_pubkey(pk: Pubkey) -> Option<Pubkey> {
    if pk == Pubkey::default() {
        None
    } else {
        Some(pk)
    }
}
