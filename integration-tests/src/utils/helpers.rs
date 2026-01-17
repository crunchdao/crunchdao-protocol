use {
    anchor_lang::{AccountDeserialize, ZeroCopy},
    solana_program_test::{BanksClient, ProgramTest, ProgramTestContext},
    solana_sdk::{
        account::Account,
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
        transaction::Transaction,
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

    // Copy into a heap allocation to avoid placing ~8MB structs on the stack.
    let size = std::mem::size_of::<T>();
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
/// 5. Retrying on transient DeadlineExceeded errors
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
    const MAX_RETRIES: usize = 5;

    let mut last_error = None;

    for retry in 0..MAX_RETRIES {
        let recent_blockhash = banks_client.get_latest_blockhash().await?;
        let transaction = Transaction::new_signed_with_payer(
            instructions,
            Some(payer),
            signers,
            recent_blockhash,
        );

        match banks_client.process_transaction(transaction).await {
            Ok(_) => return Ok(()),
            Err(e) => {
                let error_msg = format!("{:?}", e);

                if error_msg.contains("DeadlineExceeded") && retry < MAX_RETRIES - 1 {
                    eprintln!(
                        "Retrying {} (attempt {}/{}) due to DeadlineExceeded",
                        operation_name,
                        retry + 1,
                        MAX_RETRIES
                    );
                    last_error = Some(e);
                    tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;
                    continue;
                }

                return Err(format!("{} failed: {:?}", operation_name, e).into());
            }
        }
    }

    Err(format!(
        "{} failed after {} retries: {:?}",
        operation_name,
        MAX_RETRIES,
        last_error.unwrap()
    )
    .into())
}

/// Create a ProgramTest context preloaded with the coordinator program and the provided wallets.
pub async fn setup_coordinator_test(funded_signers: &[&Keypair]) -> ProgramTestContext {
    let manifest_dir = env!("CARGO_MANIFEST_DIR");
    let deploy_dir = format!("{}/../target/deploy", manifest_dir);
    std::env::set_var("SBF_OUT_DIR", &deploy_dir);

    let mut program_test = ProgramTest::default();
    program_test.prefer_bpf(true);
    program_test.add_program("coordinator", coordinator::ID, None);

    for signer in funded_signers {
        program_test.add_account(
            signer.pubkey(),
            Account {
                lamports: 10_000_000_000,
                data: vec![],
                owner: system_program::ID,
                executable: false,
                rent_epoch: 0,
            },
        );
    }

    program_test.start_with_context().await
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
