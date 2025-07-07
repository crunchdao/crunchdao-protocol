import os from 'os';
import path from 'path';
import fs from 'fs';
import { CrunchConfig } from './types';

export class ConfigManager {
  private configPath = path.join(os.homedir(), '.crunch', 'config.json');
  
  private defaultConfig: CrunchConfig = {
    network: 'localnet',
    wallet: '~/.config/solana/id.json',
    loglevel: 'info',
    profiles: {}
  };

  load(): CrunchConfig {
    try {
      if (fs.existsSync(this.configPath)) {
        const configData = fs.readFileSync(this.configPath, 'utf8');
        const config = JSON.parse(configData);
        return { ...this.defaultConfig, ...config };
      }
    } catch (error) {
      console.warn('Failed to load config, using defaults');
    }
    return this.defaultConfig;
  }

  save(config: CrunchConfig): void {
    try {
      const configDir = path.dirname(this.configPath);
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }
      fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2));
    } catch (error) {
      console.error('Failed to save config:', error);
    }
  }

  set(key: string, value: string): void {
    const config = this.load();
    (config as any)[key] = value;
    this.save(config);
  }

  useProfile(profileName: string): void {
    const config = this.load();
    const profile = config.profiles[profileName];
    if (profile) {
      Object.assign(config, profile);
      this.save(config);
    } else {
      throw new Error(`Profile '${profileName}' not found`);
    }
  }

  // Initialize config file with defaults if it doesn't exist
  initializeIfNeeded(): void {
    if (!fs.existsSync(this.configPath)) {
      this.save(this.defaultConfig);
    }
  }
}