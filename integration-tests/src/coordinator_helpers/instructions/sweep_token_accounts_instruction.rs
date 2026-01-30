use {
    crate::{
        coordinator_helpers::instructions::helpers::{config_pda, coordinator_pda, crunch_pda},
        utils::helpers::submit_transaction,
    },
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator::constants::{CRUNCH_AUTHORITY_SEED, CRUNCH_VAULT_SEED},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::{AccountMeta, Instruction},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
};

pub async fn sweep_token_accounts(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    crunch_name: &str,
    usdc_mint: Pubkey,
    source_account: Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let crunch = crunch_pda(crunch_name);

    let reward_vault = Pubkey::find_program_address(
        &[CRUNCH_VAULT_SEED.as_bytes(), crunch.as_ref()],
        &coordinator::ID,
    )
    .0;

    let reward_vault_authority = Pubkey::find_program_address(
        &[CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.as_ref()],
        &coordinator::ID,
    )
    .0;

    let accounts = coordinator::accounts::SweepTokenAccounts {
        signer: signer.pubkey(),
        coordinator: coordinator_pda(&signer.pubkey()),
        config: config_pda(),
        usdc_mint,
        crunch,
        reward_vault_authority,
        reward_vault,
        source_token_account: source_account,
        token_program: spl_token::ID,
    }
    .to_account_metas(None);

    let data = coordinator::instruction::SweepTokenAccounts {
        crunch_name: crunch_name.to_string(),
    }
    .data();

    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts,
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        "Sweep token account",
    )
    .await
}
