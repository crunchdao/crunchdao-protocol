use solana_sdk::signature::{Keypair, Signer};
use std::str::FromStr;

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

pub fn setup(_props: SetupProps) -> SetupResult {
    let crunch_token_mint = Keypair::new();
    let mut svm = litesvm::LiteSVM::new();
    let payer = Keypair::new();

    // Use the program IDs from the Anchor.toml - convert to solana_address::Address
    let coordinator_pool_bytes: [u8; 32] = solana_sdk::pubkey::Pubkey::from_str("EPub1ykNBPdYLSDfb8RV6iZ8EYFMvVs5fBvaWiCgdRnS").unwrap().to_bytes();
    let staking_bytes: [u8; 32] = solana_sdk::pubkey::Pubkey::from_str("H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc").unwrap().to_bytes();
    let coordinator_bytes: [u8; 32] = solana_sdk::pubkey::Pubkey::from_str("CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN").unwrap().to_bytes();

    svm.add_program_from_file(
        coordinator_pool_bytes,
        "target/deploy/coordinator_pool.so",
    )
    .unwrap();

    svm.add_program_from_file(staking_bytes, "target/deploy/staking.so")
        .unwrap();

    svm.add_program_from_file(
        coordinator_bytes,
        "target/deploy/coordinator.so",
    )
    .unwrap();

    let payer_address_bytes: [u8; 32] = payer.pubkey().to_bytes();
    svm.airdrop(&payer_address_bytes.into(), 100_000_000_000).unwrap();

    SetupResult {
        svm,
        payer,
        crunch_token_mint,
    }
}
