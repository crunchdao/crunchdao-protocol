use {
    anchor_lang::{AccountDeserialize, ZeroCopy},
    solana_program_test::BanksClient,
    solana_sdk::pubkey::Pubkey,
};

pub async fn fetch_account_data<T: AccountDeserialize>(
    banks_client: &mut BanksClient,
    account: &Pubkey,
) -> T {
    let account_data = banks_client
        .get_account(*account)
        .await
        .unwrap()
        .expect("Account not found");
    T::try_deserialize(&mut account_data.data.as_ref()).unwrap()
}

/// Fetch zero-copy account data (for large accounts that would overflow the stack)
/// Returns a Box to keep the large struct on the heap
pub async fn fetch_zero_copy_account<T: ZeroCopy>(
    banks_client: &mut BanksClient,
    account: &Pubkey,
) -> Box<T> {
    let account_data = banks_client
        .get_account(*account)
        .await
        .unwrap()
        .expect("Account not found");

    // Skip the 8-byte discriminator
    let data_slice = &account_data.data[8..];

    // Use bytemuck to safely cast from bytes to the zero-copy type
    Box::new(*bytemuck::from_bytes::<T>(
        &data_slice[..std::mem::size_of::<T>()],
    ))
}

#[macro_export]
macro_rules! assert_anchor_error {
    ($result:expr, $error:expr) => {
        match $result {
            Err(e) => {
                let error_code = $error as u32 + anchor_lang::error::ERROR_CODE_OFFSET;
                let error_msg = format!("{:?}", e);
                assert!(
                    error_msg.contains(&format!("0x{:x}", error_code)) ||
                    error_msg.contains(&format!("{}", error_code)),
                    "Expected error code 0x{:x} ({}) but got: {}",
                    error_code,
                    error_code,
                    error_msg
                );
            }
            Ok(_) => panic!("Expected error but instruction succeeded"),
        }
    };
}
