use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator::constants::CONFIG_SEED,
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

fn update_config_accounts(signer: &Keypair) -> coordinator::accounts::UpdateCoordinatorConfig {
    coordinator::accounts::UpdateCoordinatorConfig {
        signer: signer.pubkey(),
        config: config_pda(),
        system_program: system_program::ID,
    }
}

fn build_instruction(signer: &Keypair, data: Vec<u8>) -> Instruction {
    Instruction {
        program_id: coordinator::ID,
        accounts: update_config_accounts(signer).to_account_metas(None),
        data,
    }
}

async fn send_config_instruction(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    data: Vec<u8>,
    description: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    let instruction = build_instruction(signer, data);
    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        description,
    )
    .await
}

pub async fn propose_coordinator_authority(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    new_admin: Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator::instruction::ProposeCoordinatorAuthority { pub_key: new_admin }.data();
    send_config_instruction(
        banks_client,
        signer,
        data,
        "Propose coordinator admin authority",
    )
    .await
}

pub async fn accept_coordinator_authority(
    banks_client: &mut BanksClient,
    signer: &Keypair,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator::instruction::AcceptCoordinatorAuthority {}.data();
    send_config_instruction(
        banks_client,
        signer,
        data,
        "Accept coordinator admin authority",
    )
    .await
}

pub async fn update_foundation_margin_percentage(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    value: u8,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator::instruction::UpdateFoundationMarginPercentage {
        foundation_margin_percentage: value,
    }
    .data();
    send_config_instruction(
        banks_client,
        signer,
        data,
        "Update foundation margin percentage",
    )
    .await
}

pub async fn update_burn_margin_percentage(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    value: u8,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator::instruction::UpdateBurnMarginPercentage {
        burn_margin_percentage: value,
    }
    .data();
    send_config_instruction(banks_client, signer, data, "Update burn margin percentage").await
}

pub async fn update_foundation_wallet(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    new_wallet: Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator::instruction::UpdateFoundationWallet {
        foundation_wallet: new_wallet,
    }
    .data();
    send_config_instruction(banks_client, signer, data, "Update foundation wallet").await
}

pub async fn update_burn_wallet(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    new_wallet: Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator::instruction::UpdateBurnWallet {
        burn_wallet: new_wallet,
    }
    .data();
    send_config_instruction(banks_client, signer, data, "Update burn wallet").await
}
