#!/usr/bin/env node
/**
 * Post-install script that suggests installing Python extensions.
 * This script is optional and doesn't fail installation if Python is not available.
 */

const { execSync } = require('child_process');
const chalk = require('chalk') || { cyan: (s) => s, dim: (s) => s, yellow: (s) => s };

function checkPythonAvailable() {
  try {
    execSync('python3 --version', { stdio: 'pipe' });
    return true;
  } catch {
    try {
      execSync('python --version', { stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  }
}

function checkCrunchCliInstalled() {
  try {
    execSync('pip show crunch-cli', { stdio: 'pipe' });
    return true;
  } catch {
    try {
      execSync('pip3 show crunch-cli', { stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  }
}

function main() {
  console.log();
  console.log('💡 ' + 'CrunchDAO CLI Extensions');
  console.log();

  if (!checkPythonAvailable()) {
    console.log('   Python not detected. Python extensions are optional.');
    console.log('   To use Python extensions, install Python 3.8+ and then run:');
    console.log('   ' + 'pip install crunch-cli');
    console.log();
    return;
  }

  if (checkCrunchCliInstalled()) {
    console.log('   ✓ Python extensions already installed');
    console.log();
    console.log('   Available commands:');
    console.log('     crunch simulate  - Run tokenomics simulations');
    console.log('     crunch analyze   - Analyze protocol data');
    console.log('     crunch model     - Model management utilities');
    console.log();
    return;
  }

  console.log('   Python is available. Install Python extensions for additional features:');
  console.log();
  console.log('   ' + 'pip install crunch-cli');
  console.log();
  console.log('   This adds:');
  console.log('     • crunch simulate - Tokenomics simulations');
  console.log('     • crunch analyze  - Protocol analytics');
  console.log('     • crunch model    - Model management');
  console.log();
}

main();
