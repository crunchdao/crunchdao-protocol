import { Command } from 'commander';
import { applyStyledHelp, helpStyles, formatExample } from '../shared/help-formatter';

export const competitionCommand = applyStyledHelp(new Command('competition'))
  .description('Competition operations')
  .addHelpText('after', `
${helpStyles.heading('Examples:')}
  ${formatExample('crunch competition list', 'List all competitions')}
`)
  .action(() => {
    competitionCommand.outputHelp();
  });

// Placeholder - full implementation would follow the pattern
competitionCommand
  .command('list')
  .description('List competitions')
  .action(() => console.log('Competition list - implementation pending'));