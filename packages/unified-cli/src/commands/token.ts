import { Command } from 'commander';
import { applyStyledHelp, helpStyles, formatExample } from '../shared/help-formatter';

export const tokenCommand = applyStyledHelp(new Command('token'))
  .description('Token operations')
  .addHelpText('after', `
${helpStyles.heading('Examples:')}
  ${formatExample('crunch token setup', 'Setup token configuration')}
`)
  .action(() => {
    tokenCommand.outputHelp();
  });

tokenCommand
  .command('setup')
  .description('Setup token config')
  .action(() => console.log('Token setup - implementation pending'));