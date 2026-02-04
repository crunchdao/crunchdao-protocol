import { Command } from 'commander';
import chalk from 'chalk';
import { handleCommand } from '../shared/command-handler';
import { StakingClient } from '../clients/staking-client';
import { formatOutput } from '../shared/output';
import { applyStyledHelp, helpStyles, formatExample } from '../shared/help-formatter';

export const stakingCommand = applyStyledHelp(new Command('staking'))
  .description('Token staking and delegation')
  .addHelpText('before', `
${helpStyles.heading('Description:')}
  Manage CRNCH token staking, delegation, and reward claiming.
  Staking allows you to earn rewards by delegating tokens to coordinators.
`)
  .addHelpText('after', `
${helpStyles.heading('Examples:')}
  ${formatExample('crunch staking deposit 1000', 'Deposit tokens to start staking')}
  
  ${formatExample('crunch staking delegate 7x8yF...3k9L 500', 'Delegate to a coordinator')}
  
  ${formatExample('crunch staking positions', 'Check your positions')}
  ${formatExample('crunch staking rewards', 'Check claimable rewards')}
  
  ${formatExample('crunch staking claim', 'Claim rewards')}
  ${formatExample('crunch staking withdraw 200', 'Withdraw tokens')}

${helpStyles.heading('Documentation:')}
  ${helpStyles.url('https://protocol.crunchdao.com/cli/staking')}
`)
  .action(() => {
    stakingCommand.outputHelp();
  });

// Deposit command
stakingCommand
  .command('deposit')
  .description('Deposit CRNCH tokens to stake')
  .argument('<amount>', 'Amount of CRNCH tokens to deposit')
  .action(handleCommand(async (amount: string, options, globalConfig) => {
    const client = new StakingClient(globalConfig);
    const result = await client.deposit(parseFloat(amount));
    
    console.log(chalk.green('✅ Deposit successful'));
    console.log(formatOutput(result, globalConfig.outputFormat));
  }));

// Withdraw command
stakingCommand
  .command('withdraw')
  .description('Withdraw CRNCH tokens from stake')
  .argument('<amount>', 'Amount of CRNCH tokens to withdraw')
  .action(handleCommand(async (amount: string, options, globalConfig) => {
    const client = new StakingClient(globalConfig);
    const result = await client.withdraw(parseFloat(amount));
    
    console.log(chalk.green('✅ Withdrawal successful'));
    console.log(formatOutput(result, globalConfig.outputFormat));
  }));

// Delegate command
stakingCommand
  .command('delegate')
  .description('Delegate tokens to a coordinator')
  .argument('<coordinator>', 'Coordinator address to delegate to')
  .argument('<amount>', 'Amount of tokens to delegate')
  .action(handleCommand(async (coordinator: string, amount: string, options, globalConfig) => {
    const client = new StakingClient(globalConfig);
    const result = await client.delegate(coordinator, parseFloat(amount));
    
    console.log(chalk.green('✅ Delegation successful'));
    console.log(formatOutput(result, globalConfig.outputFormat));
  }));

// Undelegate command
stakingCommand
  .command('undelegate')
  .description('Undelegate tokens from a coordinator')
  .argument('<coordinator>', 'Coordinator address to undelegate from')
  .argument('<amount>', 'Amount of tokens to undelegate')
  .action(handleCommand(async (coordinator: string, amount: string, options, globalConfig) => {
    const client = new StakingClient(globalConfig);
    const result = await client.undelegate(coordinator, parseFloat(amount));
    
    console.log(chalk.green('✅ Undelegation successful'));
    console.log(formatOutput(result, globalConfig.outputFormat));
  }));

// Positions command
stakingCommand
  .command('positions')
  .description('Show your staking positions')
  .action(handleCommand(async (options, globalConfig) => {
    const client = new StakingClient(globalConfig);
    const positions = await client.getPositions();
    
    if (positions.length === 0) {
      console.log(chalk.yellow('No staking positions found'));
      return;
    }
    
    console.log(chalk.bold('Your Staking Positions:'));
    console.log(formatOutput(positions, globalConfig.outputFormat));
  }));

// Available command  
stakingCommand
  .command('available')
  .description('Show available balance')
  .action(handleCommand(async (options, globalConfig) => {
    const client = new StakingClient(globalConfig);
    const available = await client.getAvailableBalance();
    
    console.log(chalk.bold('Available to Stake:'));
    console.log(formatOutput({ available_balance: available }, globalConfig.outputFormat));
  }));

// Rewards command
stakingCommand
  .command('rewards')
  .description('Show claimable rewards')
  .action(handleCommand(async (options, globalConfig) => {
    const client = new StakingClient(globalConfig);
    const rewards = await client.getRewards();
    
    if (rewards.total === 0) {
      console.log(chalk.yellow('No claimable rewards found'));
      return;
    }
    
    console.log(chalk.bold('Claimable Rewards:'));
    console.log(formatOutput(rewards, globalConfig.outputFormat));
  }));

// Claim command
stakingCommand
  .command('claim')
  .description('Claim pending rewards')
  .action(handleCommand(async (options, globalConfig) => {
    const client = new StakingClient(globalConfig);
    const result = await client.claimRewards();
    
    console.log(chalk.green('✅ Rewards claimed successfully'));
    console.log(formatOutput(result, globalConfig.outputFormat));
  }));

// Accounts command
stakingCommand
  .command('accounts')
  .description('Show staking account addresses')
  .action(handleCommand(async (options, globalConfig) => {
    const client = new StakingClient(globalConfig);
    const accounts = await client.getStakingAccounts();
    
    console.log(chalk.bold('Staking Accounts:'));
    console.log(formatOutput(accounts, globalConfig.outputFormat));
  }));

// Positions accounts command
stakingCommand
  .command('positions-accounts')
  .description('Show position account addresses')
  .action(handleCommand(async (options, globalConfig) => {
    const client = new StakingClient(globalConfig);
    const accounts = await client.getPositionAccounts();
    
    console.log(chalk.bold('Position Accounts:'));
    console.log(formatOutput(accounts, globalConfig.outputFormat));
  }));