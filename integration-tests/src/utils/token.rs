use {
    solana_program_test::BanksClient,
    solana_sdk::{
        program_pack::Pack,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_instruction,
        transaction::Transaction,
    },
    spl_associated_token_account::{
        get_associated_token_address,
        instruction::create_associated_token_account as spl_create_associated_token_account,
    },
    spl_token::state::{Account as TokenAccount, Mint},
};

pub async fn init_mint_account(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    mint: &Keypair,
    decimals: u8,
) {
    let rent = banks_client.get_rent().await.unwrap();
    let mint_rent = rent.minimum_balance(Mint::LEN);

    // Create mint account
    let create_account_ix = system_instruction::create_account(
        &payer.pubkey(),
        &mint.pubkey(),
        mint_rent,
        Mint::LEN as u64,
        &spl_token::ID,
    );

    // Initialize mint
    let init_mint_ix = spl_token::instruction::initialize_mint(
        &spl_token::ID,
        &mint.pubkey(),
        &payer.pubkey(),
        None,
        decimals,
    )
    .unwrap();

    let recent_blockhash = banks_client.get_latest_blockhash().await.unwrap();
    let transaction = Transaction::new_signed_with_payer(
        &[create_account_ix, init_mint_ix],
        Some(&payer.pubkey()),
        &[payer, mint],
        recent_blockhash,
    );

    banks_client.process_transaction(transaction).await.unwrap();
}

pub async fn create_token_account(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    account: &Keypair,
    mint: &Pubkey,
    owner: &Pubkey,
) {
    let rent = banks_client.get_rent().await.unwrap();
    let account_rent = rent.minimum_balance(TokenAccount::LEN);

    // Create token account
    let create_account_ix = system_instruction::create_account(
        &payer.pubkey(),
        &account.pubkey(),
        account_rent,
        TokenAccount::LEN as u64,
        &spl_token::ID,
    );

    // Initialize token account
    let init_account_ix =
        spl_token::instruction::initialize_account(&spl_token::ID, &account.pubkey(), mint, owner)
            .unwrap();

    let recent_blockhash = banks_client.get_latest_blockhash().await.unwrap();
    let transaction = Transaction::new_signed_with_payer(
        &[create_account_ix, init_account_ix],
        Some(&payer.pubkey()),
        &[payer, account],
        recent_blockhash,
    );

    banks_client.process_transaction(transaction).await.unwrap();
}

pub async fn create_associated_token_account(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    owner: &Pubkey,
    mint: &Pubkey,
) -> Pubkey {
    let ata = get_associated_token_address(owner, mint);
    if banks_client.get_account(ata).await.unwrap().is_some() {
        return ata;
    }
    let ix = spl_create_associated_token_account(&payer.pubkey(), owner, mint, &spl_token::ID);

    let recent_blockhash = banks_client.get_latest_blockhash().await.unwrap();
    let transaction = Transaction::new_signed_with_payer(
        &[ix],
        Some(&payer.pubkey()),
        &[payer],
        recent_blockhash,
    );

    banks_client.process_transaction(transaction).await.unwrap();
    ata
}

pub async fn mint_to(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    mint: &Pubkey,
    destination: &Pubkey,
    amount: u64,
) {
    let mint_to_ix = spl_token::instruction::mint_to(
        &spl_token::ID,
        mint,
        destination,
        &payer.pubkey(),
        &[],
        amount,
    )
    .unwrap();

    let recent_blockhash = banks_client.get_latest_blockhash().await.unwrap();
    let transaction = Transaction::new_signed_with_payer(
        &[mint_to_ix],
        Some(&payer.pubkey()),
        &[payer],
        recent_blockhash,
    );

    banks_client.process_transaction(transaction).await.unwrap();
}

pub async fn get_token_balance(banks_client: &mut BanksClient, account: &Pubkey) -> u64 {
    let account_data = banks_client.get_account(*account).await.unwrap().unwrap();
    let token_account = TokenAccount::unpack(&account_data.data).unwrap();
    token_account.amount
}

/// Create a manual (non-ATA) token account with a specific owner
/// Useful for testing recovery scenarios
pub async fn create_manual_token_account(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    mint: &Pubkey,
    owner: &Pubkey,
) -> Pubkey {
    let account = Keypair::new();
    let rent = banks_client
        .get_rent()
        .await
        .unwrap()
        .minimum_balance(TokenAccount::LEN);

    let create_account_ix = system_instruction::create_account(
        &payer.pubkey(),
        &account.pubkey(),
        rent,
        TokenAccount::LEN as u64,
        &spl_token::ID,
    );

    let init_account_ix =
        spl_token::instruction::initialize_account(&spl_token::ID, &account.pubkey(), mint, owner)
            .unwrap();

    let recent_blockhash = banks_client.get_latest_blockhash().await.unwrap();
    let transaction = Transaction::new_signed_with_payer(
        &[create_account_ix, init_account_ix],
        Some(&payer.pubkey()),
        &[payer, &account],
        recent_blockhash,
    );

    banks_client.process_transaction(transaction).await.unwrap();
    account.pubkey()
}
