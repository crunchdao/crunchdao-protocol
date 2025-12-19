use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::{AccountMeta, Instruction},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

pub async fn claim_cruncher_emissions(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    pool_data_pubkey: &Pubkey,
    pool_config_pubkey: &Pubkey,
    pool_reward_custody: &Pubkey,
    epoch_emission_custody: &Pubkey,
    coordinator: &Pubkey,
    epoch_claim_record: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let accounts = coordinator_pool::accounts::ClaimCruncherEmissions {
        payer: payer.pubkey(),
        coordinator_pool_data: *pool_data_pubkey,
        pool_config: *pool_config_pubkey,
        pool_reward_custody: *pool_reward_custody,
        epoch_emission_custody: *epoch_emission_custody,
        coordinator: *coordinator,
        epoch_claim_record: *epoch_claim_record,
        token_program: spl_token::ID,
    };

    let data = coordinator_pool::instruction::ClaimCruncherEmissions {};

    let mut account_metas = accounts.to_account_metas(None);
    account_metas.push(AccountMeta::new_readonly(system_program::ID, false));

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: account_metas,
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &[payer],
        "Claim cruncher emissions",
    )
    .await
}
