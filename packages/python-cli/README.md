# CrunchDAO Python CLI

Python companion CLI for CrunchDAO Protocol. This package is designed to work alongside the main `crunch` CLI (installed via npm).

## Installation

```bash
pip install crunch-cli
```

## Usage

The commands are accessible via the main `crunch` CLI:

```bash
# These are equivalent:
crunch model run baseline
crunch-py model run baseline
```

### Commands

```bash
# Run a simulation
crunch model run <scenario>
crunch model run baseline --output ./results

# List available scenarios
crunch model list

# Validate a scenario file
crunch model validate <scenario>
```

## Integration with Node.js CLI

When the main `crunch` CLI (from `@crunchdao/cli`) receives a `model` command, it automatically delegates to `crunch-py`.

## Development

```bash
cd packages/python-cli
pip install -e .
```
