import { Command } from 'commander';
import { applyStyledHelp, helpStyles, formatExample } from '../shared/help-formatter';

export const governanceCommand = applyStyledHelp(new Command('governance'))
  .description('Governance operations')
  .addHelpText('after', `
${helpStyles.heading('Examples:')}
  ${formatExample('crunch governance proposals', 'List active proposals')}
`)
  .action(() => {
    governanceCommand.outputHelp();
  });

governanceCommand
  .command('proposals')
  .description('List active proposals')
  .action(() => console.log('Governance proposals - implementation pending'));