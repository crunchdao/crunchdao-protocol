use {
    anchor_lang::{AccountDeserialize, ZeroCopy},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction, pubkey::Pubkey, signature::Keypair, transaction::Transaction,
    },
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
    let size = std::mem::size_of::<T>();
    // Allocate the backing buffer directly on the heap to avoid copying a ~8MB struct onto the stack.
    let mut boxed = Box::<T>::new_uninit();
    let target_bytes = unsafe {
        let target = boxed.as_mut();
        std::slice::from_raw_parts_mut(target.as_mut_ptr() as *mut u8, size)
    };
    target_bytes.copy_from_slice(&data_slice[..size]);
    unsafe { boxed.assume_init() }
}

/// Submit a transaction to the banks client
///
/// This helper function encapsulates the common pattern of:
/// 1. Getting the latest blockhash
/// 2. Creating a signed transaction
/// 3. Processing the transaction
/// 4. Formatting errors with context
///
/// # Arguments
/// * `banks_client` - The banks client to submit the transaction to
/// * `instructions` - Slice of instructions to include in the transaction
/// * `payer` - The transaction fee payer pubkey
/// * `signers` - Slice of keypairs that will sign the transaction
/// * `operation_name` - Description of the operation for error messages (e.g., "Register coordinator")
pub async fn submit_transaction(
    banks_client: &mut BanksClient,
    instructions: &[Instruction],
    payer: &Pubkey,
    signers: &[&Keypair],
    operation_name: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    let recent_blockhash = banks_client.get_latest_blockhash().await?;
    let transaction =
        Transaction::new_signed_with_payer(instructions, Some(payer), signers, recent_blockhash);

    banks_client
        .process_transaction(transaction)
        .await
        .map_err(|e| format!("{} failed: {:?}", operation_name, e).into())
}

#[macro_export]
macro_rules! assert_anchor_error {
    ($result:expr, $error:expr) => {
        match $result {
            Err(e) => {
                let error_code = $error as u32 + anchor_lang::error::ERROR_CODE_OFFSET;
                let error_msg = format!("{:?}", e);
                assert!(
                    error_msg.contains(&format!("0x{:x}", error_code))
                        || error_msg.contains(&format!("{}", error_code)),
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
