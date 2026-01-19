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
    source_accounts: Vec<Pubkey>,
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

    let mut accounts = coordinator::accounts::SweepTokenAccounts {
        signer: signer.pubkey(),
        coordinator: coordinator_pda(&signer.pubkey()),
        config: config_pda(),
        usdc_mint,
        crunch,
        reward_vault_authority,
        reward_vault,
        token_program: spl_token::ID,
    }
    .to_account_metas(None);

    for source_account in source_accounts {
        accounts.push(AccountMeta {
            pubkey: source_account,
            is_signer: false,
            is_writable: true,
        });
    }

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
        "Sweep token accounts",
    )
    .await
}
