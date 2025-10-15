use solana_pubkey::Pubkey;
use solana_sdk::signature::{Keypair, Signer};

const TARGET_DIR: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../target/deploy");

pub struct SetupProps {
    pub init_config: bool,
    pub init_target: bool,
    pub init_mint: bool,
    pub init_pool_data: bool,
    pub init_publishers: bool,
    pub reward_amount_override: Option<u64>,
}

pub struct SetupResult {
    pub svm: litesvm::LiteSVM,
    pub payer: Keypair,
    pub crunch_token_mint: Keypair,
}

pub fn setup(props: SetupProps) -> SetupResult {
    let SetupProps {
        init_config,
        init_target,
        init_mint,
        init_pool_data,
        init_publishers,
        reward_amount_override,
    } = props;

    let crunch_token_mint = Keypair::new();
    let mut svm = litesvm::LiteSVM::new();
    let payer = Keypair::new();

    svm.add_program_from_file(
        coordinator_pool::ID.to_bytes(),
        TARGET_DIR.to_string() + "/coordinator_pool.so",
    )
    .unwrap();

    svm.add_program_from_file(
        staking::ID.to_bytes(),
        TARGET_DIR.to_string() + "/staking.so",
    )
    .unwrap();

    svm.add_program_from_file(
        coordinator::ID.to_bytes(),
        TARGET_DIR.to_string() + "/coordinator.so",
    )
    .unwrap();

    let payer_pubkey = Pubkey::from(payer.pubkey().to_bytes());
    svm.airdrop(&payer_pubkey, 100_000_000_000).unwrap();

    SetupResult {
        svm,
        payer,
        crunch_token_mint,
    }
}
