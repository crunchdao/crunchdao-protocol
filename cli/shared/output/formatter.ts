import { OutputResult, OutputOptions, OutputFormat } from './types';

export class OutputFormatter {
  static format(result: OutputResult, options: OutputOptions): string {
    if (options.quiet && result.success) return '';
    
    switch (options.format) {
      case 'json':
        return JSON.stringify(result, null, options.verbose ? 2 : 0);
      case 'table':
        return this.formatTable(result.data);
      case 'csv':
        return this.formatCSV(result.data);
      case 'yaml':
        return this.formatYAML(result);
      default:
        return JSON.stringify(result, null, options.verbose ? 2 : 0);
    }
  }

  static formatError(error: any): OutputResult {
    return {
      success: false,
      error: {
        code: error.code || 'UNKNOWN_ERROR',
        message: error.message || String(error),
        details: error.stack || error
      },
      metadata: {
        timestamp: new Date().toISOString(),
        command: process.argv.slice(2).join(' ')
      }
    };
  }

  static formatSuccess<T>(data: T, command: string): OutputResult<T> {
    return {
      success: true,
      data,
      metadata: {
        timestamp: new Date().toISOString(),
        command
      }
    };
  }

  private static formatTable(data: any): string {
    if (!data) return '';
    
    if (Array.isArray(data)) {
      if (data.length === 0) return 'No data';
      
      const headers = Object.keys(data[0]);
      const headerRow = headers.join('\t');
      const rows = data.map(row => headers.map(h => row[h] || '').join('\t'));
      
      return [headerRow, ...rows].join('\n');
    }
    
    if (typeof data === 'object') {
      return Object.entries(data)
        .map(([key, value]) => `${key}\t${value}`)
        .join('\n');
    }
    
    return String(data);
  }

  private static formatCSV(data: any): string {
    if (!data) return '';
    
    if (Array.isArray(data)) {
      if (data.length === 0) return '';
      
      const headers = Object.keys(data[0]);
      const headerRow = headers.join(',');
      const rows = data.map(row => 
        headers.map(h => {
          const value = row[h] || '';
          return typeof value === 'string' && value.includes(',') ? `"${value}"` : value;
        }).join(',')
      );
      
      return [headerRow, ...rows].join('\n');
    }
    
    if (typeof data === 'object') {
      return Object.entries(data)
        .map(([key, value]) => `${key},${value}`)
        .join('\n');
    }
    
    return String(data);
  }

  private static formatYAML(result: OutputResult): string {
    const yamlLines: string[] = [];
    
    yamlLines.push(`success: ${result.success}`);
    
    if (result.data !== undefined) {
      yamlLines.push('data:');
      yamlLines.push(...this.objectToYAML(result.data, 1));
    }
    
    if (result.error) {
      yamlLines.push('error:');
      yamlLines.push(`  code: ${result.error.code}`);
      yamlLines.push(`  message: "${result.error.message}"`);
      if (result.error.details) {
        yamlLines.push('  details:');
        yamlLines.push(...this.objectToYAML(result.error.details, 2));
      }
    }
    
    if (result.metadata) {
      yamlLines.push('metadata:');
      yamlLines.push(...this.objectToYAML(result.metadata, 1));
    }
    
    return yamlLines.join('\n');
  }

  private static objectToYAML(obj: any, indent: number): string[] {
    const spaces = '  '.repeat(indent);
    const lines: string[] = [];
    
    if (Array.isArray(obj)) {
      obj.forEach((item, index) => {
        lines.push(`${spaces}- ${this.valueToYAML(item, indent + 1)}`);
      });
    } else if (typeof obj === 'object' && obj !== null) {
      Object.entries(obj).forEach(([key, value]) => {
        if (typeof value === 'object' && value !== null) {
          lines.push(`${spaces}${key}:`);
          lines.push(...this.objectToYAML(value, indent + 1));
        } else {
          lines.push(`${spaces}${key}: ${this.valueToYAML(value, indent)}`);
        }
      });
    }
    
    return lines;
  }

  private static valueToYAML(value: any, indent: number): string {
    if (typeof value === 'string') {
      return value.includes('\n') || value.includes('"') ? `"${value.replace(/"/g, '\\"')}"` : value;
    }
    return String(value);
  }
}