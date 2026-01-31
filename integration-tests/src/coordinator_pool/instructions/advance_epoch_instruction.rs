use {
    crate::{coordinator_pool::pda as pool_pda, utils::helpers::submit_transaction},
    anchor_lang::{InstructionData, ToAccountMetas},
    solana_program_test::BanksClient,
    solana_sdk::{
        clock::Clock,
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    staking::utils::clock::time_to_epoch,
};

pub async fn advance_epoch(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    pool_data_pubkey: &Pubkey,
    emission_checkpoints_buffer: &Pubkey,
    coordinator_pool_reward_custody: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config = pool_pda::pool_config_pda();
    let seasons_pda = pool_pda::seasons_pda();

    let accounts = coordinator_pool::accounts::AdvanceEpoch {
        signer: signer.pubkey(),
        coordinator_pool_data: *pool_data_pubkey,
        emission_checkpoints_buffer: *emission_checkpoints_buffer,
        coordinator_pool_config: pool_config,
        seasons: seasons_pda,
        coordinator_pool_reward_custody: *coordinator_pool_reward_custody,
    };

    let data = coordinator_pool::instruction::AdvanceEpoch {};
    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        "Advance epoch",
    )
    .await
}

pub async fn advance_epoch_until_current(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    pool_data_pubkey: &Pubkey,
    emission_checkpoints_buffer: &Pubkey,
    coordinator_pool_reward_custody: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    const MAX_ATTEMPTS: usize = 32;
    const MAX_RETRIES_PER_ATTEMPT: usize = 3;

    for _ in 0..MAX_ATTEMPTS {
        let pool_account = banks_client
            .get_account(*pool_data_pubkey)
            .await?
            .ok_or("CoordinatorPoolData account not found")?;
        let last_updated_epoch = u64::from_le_bytes([
            pool_account.data[8],
            pool_account.data[9],
            pool_account.data[10],
            pool_account.data[11],
            pool_account.data[12],
            pool_account.data[13],
            pool_account.data[14],
            pool_account.data[15],
        ]);

        let clock: Clock = banks_client.get_sysvar().await?;
        let current_epoch = time_to_epoch(clock.unix_timestamp)?;

        if last_updated_epoch >= current_epoch {
            return Ok(());
        }

        let mut last_error = None;

        for retry in 0..MAX_RETRIES_PER_ATTEMPT {
            match advance_epoch(
                banks_client,
                signer,
                pool_data_pubkey,
                emission_checkpoints_buffer,
                coordinator_pool_reward_custody,
            )
            .await
            {
                Ok(_) => {
                    last_error = None;
                    break;
                }
                Err(e) => {
                    let msg = e.to_string();
                    if msg.contains("PoolDataAlreadyUpToDate")
                        || msg.contains("0x1771")
                        || msg.contains("0x1776")
                        || msg.contains("6006")
                    {
                        return Ok(());
                    }

                    // Retry on deadline exceeded errors
                    if msg.contains("DeadlineExceeded") && retry < MAX_RETRIES_PER_ATTEMPT - 1 {
                        last_error = Some(e);
                        continue;
                    }

                    return Err(e);
                }
            }
        }

        // If all retries failed with DeadlineExceeded, return the error
        if let Some(e) = last_error {
            return Err(e);
        }
    }

    Err("advance_epoch_until_current exceeded maximum attempts".into())
}
