use {
    crate::{
        coordinator_helpers::instructions::{
            approve_coordinator, create_crunch, register_cruncher, start_crunch,
        },
        coordinator_pool::instructions::{add_coordinator_to_pool, add_delegation},
        shared_helpers::pda as shared_pda,
        staking_helpers::{instructions::create_stake_account, pda as staking_pda},
        utils::token::mint_to,
    },
    solana_program_test::BanksClient,
    solana_sdk::{
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
};

pub struct CrunchSetup {
    pub crunch_pubkey: Pubkey,
    pub crunch_name: String,
    pub coordinator_wallet: Pubkey,
    pub cruncher1_wallet: Pubkey,
    pub cruncher2_wallet: Pubkey,
    pub cruncher1_pda: Pubkey,
    pub cruncher2_pda: Pubkey,
    pub cruncher1: Keypair,
    pub cruncher2: Keypair,
}

pub async fn setup_crunch_with_crunchers(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    coordinator: &Keypair,
    coordinator_pubkey: &Pubkey,
    pool_data_pubkey: &Pubkey,
    mint_pubkey: &Pubkey,
    crunch_name: &str,
    payout_amount: u64,
    max_models_per_cruncher: u8,
) -> Result<CrunchSetup, Box<dyn std::error::Error>> {
    let coordinator_wallet = coordinator.pubkey();

    // Create two crunchers
    let cruncher1 = Keypair::new();
    let cruncher2 = Keypair::new();
    let cruncher1_wallet = cruncher1.pubkey();
    let cruncher2_wallet = cruncher2.pubkey();

    println!("\n[Crunch Setup] Coordinator and cruncher wallets created");
    println!("  Coordinator: {}", coordinator_wallet);
    println!("  Cruncher1: {}", cruncher1_wallet);
    println!("  Cruncher2: {}", cruncher2_wallet);

    // Add coordinator to pool and approve
    println!("\n[Crunch Setup] Approving coordinator and adding self-stake");
    add_coordinator_to_pool(banks_client, payer, pool_data_pubkey, &coordinator_wallet)
        .await
        .expect("Failed to add coordinator to pool");

    approve_coordinator(banks_client, payer, &coordinator_wallet)
        .await
        .expect("Failed to approve coordinator");
    println!("  Coordinator approved: {}", coordinator_wallet);

    // Create stake account for coordinator and add self-stake
    create_stake_account(banks_client, coordinator, *mint_pubkey)
        .await
        .expect("Failed to create stake account");

    let (coordinator_deposit, _) = staking_pda::deposit_pda(&coordinator_wallet);
    mint_to(
        banks_client,
        payer,
        mint_pubkey,
        &coordinator_deposit,
        150_000_000, // 150M tokens (more than 100M minimum)
    )
    .await;
    println!("  Minted 150M CRNCH to coordinator deposit");

    add_delegation(
        banks_client,
        coordinator,
        pool_data_pubkey,
        coordinator_pubkey,
        150_000_000,
    )
    .await
    .expect("Failed to add coordinator self-stake");
    println!("  Coordinator self-staked 150M CRNCH");

    // Create and start crunch
    println!("\n[Crunch Setup] Creating and starting crunch");

    let crunch_pubkey = create_crunch(
        banks_client,
        coordinator,
        pool_data_pubkey,
        *mint_pubkey,
        crunch_name.to_string(),
        payout_amount,
        max_models_per_cruncher,
    )
    .await
    .expect("Failed to create crunch");
    println!("  Crunch created: {}", crunch_pubkey);

    // Fund the crunch reward vault
    let crunch_reward_vault = Pubkey::find_program_address(
        &[
            coordinator::constants::CRUNCH_VAULT_SEED.as_bytes(),
            crunch_pubkey.as_ref(),
        ],
        &coordinator::ID,
    )
    .0;
    mint_to(
        banks_client,
        payer,
        mint_pubkey,
        &crunch_reward_vault,
        200_000, // Fund with at least total_margins
    )
    .await;
    println!("  Funded crunch reward vault with 200K CRNCH");

    start_crunch(banks_client, coordinator, crunch_name, *mint_pubkey)
        .await
        .expect("Failed to start crunch");
    println!("  Crunch started");

    // Register crunchers
    println!("\n[Crunch Setup] Registering crunchers");
    register_cruncher(
        banks_client,
        &cruncher1,
        payer,
        crunch_name,
        "cruncher1".to_string(),
        cruncher1_wallet,
    )
    .await
    .expect("Failed to register cruncher1");
    println!("  Cruncher1 registered");

    register_cruncher(
        banks_client,
        &cruncher2,
        payer,
        crunch_name,
        "cruncher2".to_string(),
        cruncher2_wallet,
    )
    .await
    .expect("Failed to register cruncher2");
    println!("  Cruncher2 registered");

    let (cruncher1_pda, _) = shared_pda::cruncher_pda(&cruncher1_wallet);
    let (cruncher2_pda, _) = shared_pda::cruncher_pda(&cruncher2_wallet);

    Ok(CrunchSetup {
        crunch_pubkey,
        crunch_name: crunch_name.to_string(),
        coordinator_wallet,
        cruncher1_wallet,
        cruncher2_wallet,
        cruncher1_pda,
        cruncher2_pda,
        cruncher1,
        cruncher2,
    })
}
