import Table from 'cli-table3';
import chalk from 'chalk';
import YAML from 'yaml';

export function formatOutput(data: any, format: 'json' | 'table' | 'yaml'): string {
  switch (format) {
    case 'json':
      return JSON.stringify(data, null, 2);
    
    case 'yaml':
      return YAML.stringify(data);
    
    case 'table':
      return formatTable(data);
    
    default:
      throw new Error(`Unsupported output format: ${format}`);
  }
}

function formatTable(data: any): string {
  if (Array.isArray(data)) {
    return formatArrayAsTable(data);
  } else if (typeof data === 'object' && data !== null) {
    return formatObjectAsTable(data);
  } else {
    return String(data);
  }
}

function formatArrayAsTable(data: any[]): string {
  if (data.length === 0) {
    return chalk.yellow('No data to display');
  }

  // Get all unique keys from all objects
  const keys = [...new Set(data.flatMap(item => Object.keys(item)))];
  
  const table = new Table({
    head: keys.map(key => chalk.bold(key)),
    style: {
      head: ['cyan'],
      border: ['grey']
    }
  });

  data.forEach(item => {
    const row = keys.map(key => {
      const value = item[key];
      if (value === undefined || value === null) {
        return chalk.dim('—');
      }
      return formatValue(value);
    });
    table.push(row);
  });

  return table.toString();
}

function formatObjectAsTable(data: object): string {
  const table = new Table({
    head: [chalk.bold('Property'), chalk.bold('Value')],
    style: {
      head: ['cyan'],
      border: ['grey']
    }
  });

  Object.entries(data).forEach(([key, value]) => {
    table.push([
      chalk.bold(key),
      formatValue(value)
    ]);
  });

  return table.toString();
}

function formatValue(value: any): string {
  if (value === null || value === undefined) {
    return chalk.dim('—');
  }
  
  if (typeof value === 'boolean') {
    return value ? chalk.green('✓') : chalk.red('✗');
  }
  
  if (typeof value === 'number') {
    return chalk.cyan(value.toLocaleString());
  }
  
  if (typeof value === 'string') {
    // Format addresses
    if (value.length === 44 && /^[A-Za-z0-9]+$/.test(value)) {
      return chalk.blue(`${value.slice(0, 4)}...${value.slice(-4)}`);
    }
    
    // Format URLs
    if (value.startsWith('http://') || value.startsWith('https://')) {
      return chalk.underline(value);
    }
    
    return value;
  }
  
  if (Array.isArray(value)) {
    return value.length > 3 
      ? `[${value.slice(0, 3).join(', ')}... +${value.length - 3}]`
      : `[${value.join(', ')}]`;
  }
  
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  
  return String(value);
}