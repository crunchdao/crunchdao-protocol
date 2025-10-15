pub fn init_config(
    svm: &mut litesvm::LiteSVM,
    payer: &Keypair,
    crunch_token_mint: &Keypair,
) -> TransactionResult {
    let init_config_data = staking::instruction::InitConfig {};

    let instruction = Instruction {
        program_id: staking::ID,
        accounts: accounts.to_account_metas(None),
        data: init_config_data.data(),
    };

    let transaction = Transaction::new_signed_with_payer(
        &[instruction],
        Some(&payer.pubkey()),
        &[payer],
        svm.latest_blockhash(),
    );

    svm.send_transaction(init_config_ix)
}
