use crate::errors::ErrorCode;
use crate::{
    constants::{ANCHOR_DISCRIMINATOR, CONFIG_SEED, SMP_HOTKEY},
    state::{CoordinatorConfig, Cruncher, SmpHotkey},
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct CreateHotkeyForCruncher<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = coordinator_config.bump,
        constraint = coordinator_config.coordinator_admin_authority == signer.key() @ ErrorCode::OnlyAdminAllowed,
    )]
    pub coordinator_config: Account<'info, CoordinatorConfig>,

    #[account(
        init_if_needed,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + SmpHotkey::INIT_SPACE,
        seeds = [SMP_HOTKEY.as_bytes(), cruncher.wallet.key().as_ref()],
        bump,
    )]
    pub smp_hotkey: Account<'info, SmpHotkey>,

    #[account()]
    pub cruncher: Account<'info, Cruncher>,

    pub system_program: Program<'info, System>,
}

pub fn create_hotkey_for_cruncher(
    ctx: Context<CreateHotkeyForCruncher>,
    hotkey: Pubkey,
) -> Result<()> {
    let smp_hotkey = &mut ctx.accounts.smp_hotkey;
    let cruncher = &ctx.accounts.cruncher;

    if smp_hotkey.owner == Pubkey::default() {
        smp_hotkey.hotkey = hotkey;
        smp_hotkey.owner = cruncher.wallet;
        msg!("hotkey created for owner {}", smp_hotkey.owner);
    }
    Ok(())
}
