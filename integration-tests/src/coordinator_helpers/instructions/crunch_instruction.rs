use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator::constants::{
        CONFIG_SEED, COORDINATOR_SEED, CRUNCH_AUTHORITY_SEED, CRUNCH_SEED, CRUNCH_VAULT_SEED,
    },
    coordinator_pool::constants::COORDINATOR_POOL_CONFIG,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

fn config_pda() -> Pubkey {
    Pubkey::find_program_address(&[CONFIG_SEED.as_bytes()], &coordinator::ID).0
}

fn coordinator_pda(owner: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[COORDINATOR_SEED.as_bytes(), owner.as_ref()],
        &coordinator::ID,
    )
    .0
}

pub async fn create_crunch(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    pool_data: &Pubkey,
    usdc_mint: Pubkey,
    crunch_name: String,
    payout_amount: u64,
    max_models_per_cruncher: u8,
) -> Result<Pubkey, Box<dyn std::error::Error>> {
    let crunch = Pubkey::find_program_address(
        &[CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        &coordinator::ID,
    )
    .0;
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
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let accounts = coordinator::accounts::CreateCrunch {
        signer: signer.pubkey(),
        coordinator: coordinator_pda(&signer.pubkey()),
        coordinator_pool_config_account: pool_config,
        coordinator_pool_data: *pool_data,
        crunch,
        reward_vault,
        config: config_pda(),
        usdc_mint,
        reward_vault_authority,
        coordinator_pool_program: coordinator_pool::ID,
        token_program: spl_token::ID,
        system_program: system_program::ID,
    };

    let data = coordinator::instruction::CreateCrunch {
        name: crunch_name,
        payout_amount,
        max_models_per_cruncher,
    }
    .data();

    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        "Create crunch",
    )
    .await?;

    Ok(crunch)
}

pub async fn start_crunch(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    crunch_name: &str,
    usdc_mint: Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let crunch = Pubkey::find_program_address(
        &[CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        &coordinator::ID,
    )
    .0;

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

    let accounts = coordinator::accounts::StartCrunch {
        signer: signer.pubkey(),
        crunch,
        coordinator: coordinator_pda(&signer.pubkey()),
        config: config_pda(),
        reward_vault,
        reward_vault_authority,
        usdc_mint,
        system_program: system_program::ID,
    };

    let data = coordinator::instruction::StartCrunch {
        _crunch_name: crunch_name.to_string(),
    }
    .data();

    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        "Start crunch",
    )
    .await
}
