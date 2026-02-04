import { Command } from 'commander';

export const competitionCommand = new Command('competition')
  .description('Competition management and participation');

// Placeholder - full implementation would follow the pattern
competitionCommand
  .command('list')
  .description('List all competitions')
  .action(() => console.log('Competition list - implementation pending'));