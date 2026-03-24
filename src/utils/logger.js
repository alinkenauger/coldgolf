import chalk from 'chalk';

export const log = {
  info: (msg) => console.log(chalk.blue('ℹ'), msg),
  success: (msg) => console.log(chalk.green('✓'), msg),
  warn: (msg) => console.log(chalk.yellow('⚠'), msg),
  error: (msg) => console.log(chalk.red('✗'), msg),
  step: (msg) => console.log(chalk.cyan('→'), msg),
  divider: () => console.log(chalk.gray('─'.repeat(50))),
  header: (msg) => {
    console.log('');
    console.log(chalk.bold.white(msg));
    log.divider();
  },
  table: (data) => console.table(data),
};

export function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
