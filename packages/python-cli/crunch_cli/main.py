#!/usr/bin/env python3
"""
CrunchDAO Python CLI - companion to the main Node.js CLI.

This CLI provides Python-native commands that integrate with the
main `crunch` CLI. Commands here are called via:
    crunch model run <scenario>
    
Which the Node.js CLI delegates to:
    crunch-py model run <scenario>
"""

import json
import sys
from pathlib import Path

import click
from rich.console import Console
from rich.table import Table

console = Console()


@click.group()
@click.version_option()
def main():
    """CrunchDAO Python CLI - model & simulation tools."""
    pass


@main.group()
def model():
    """Model & simulation tools."""
    pass


@model.command("run")
@click.argument("scenario")
@click.option("--output", "-o", type=click.Path(), help="Output directory")
@click.option("--quiet", "-q", is_flag=True, help="Minimal output")
def model_run(scenario: str, output: str, quiet: bool):
    """Run a simulation scenario.
    
    SCENARIO is the name of a scenario file (without .yaml extension)
    or a path to a scenario file.
    """
    # Find modeling directory (relative to this package or from env)
    modeling_dir = _find_modeling_dir()
    if not modeling_dir:
        console.print("[red]Error:[/red] Could not find modeling directory.")
        console.print("Set CRUNCH_MODELING_DIR environment variable or run from repo root.")
        sys.exit(1)
    
    # Add modeling dir to path
    sys.path.insert(0, str(modeling_dir))
    
    # Resolve scenario path
    scenario_path = _resolve_scenario(scenario, modeling_dir)
    if not scenario_path:
        console.print(f"[red]Error:[/red] Scenario not found: {scenario}")
        _list_available_scenarios(modeling_dir)
        sys.exit(1)
    
    if not quiet:
        console.print(f"[blue]Running simulation:[/blue] {scenario_path.stem}")
    
    try:
        from crunch_sim import SimulationEngine
        
        engine = SimulationEngine(config_path=str(scenario_path))
        engine.setup()
        
        if not quiet:
            console.print(f"  Epochs: {engine.total_epochs}")
            console.print(f"  Coordinators: {len(engine.coordinators)}")
        
        df = engine.run()
        
        if not quiet:
            console.print(f"[green]✓[/green] Completed {len(df)} epochs")
        
        # Save results if output specified
        if output:
            output_path = Path(output)
            output_path.mkdir(parents=True, exist_ok=True)
            df.to_csv(output_path / f"{scenario_path.stem}_results.csv", index=False)
            console.print(f"[green]✓[/green] Results saved to {output_path}")
            
    except ImportError as e:
        console.print(f"[red]Error:[/red] Missing dependency: {e}")
        console.print("Install modeling dependencies: pip install -e modeling/")
        sys.exit(1)
    except Exception as e:
        console.print(f"[red]Error:[/red] {e}")
        sys.exit(1)


@model.command("list")
def model_list():
    """List available simulation scenarios."""
    modeling_dir = _find_modeling_dir()
    if not modeling_dir:
        console.print("[red]Error:[/red] Could not find modeling directory.")
        sys.exit(1)
    
    _list_available_scenarios(modeling_dir)


@model.command("validate")
@click.argument("scenario")
def model_validate(scenario: str):
    """Validate a scenario file."""
    import yaml
    
    modeling_dir = _find_modeling_dir()
    if not modeling_dir:
        console.print("[red]Error:[/red] Could not find modeling directory.")
        sys.exit(1)
    
    scenario_path = _resolve_scenario(scenario, modeling_dir)
    if not scenario_path:
        console.print(f"[red]Error:[/red] Scenario not found: {scenario}")
        sys.exit(1)
    
    try:
        with open(scenario_path) as f:
            data = yaml.safe_load(f)
        
        errors = []
        warnings = []
        
        # Check required fields
        if "simulation" not in data:
            errors.append("Missing 'simulation' section")
        if "coordinators" not in data:
            errors.append("Missing 'coordinators' section")
        elif not data["coordinators"]:
            warnings.append("No coordinators defined")
        
        if errors:
            console.print(f"[red]✗[/red] Validation failed: {scenario_path.name}")
            for e in errors:
                console.print(f"  [red]•[/red] {e}")
            sys.exit(1)
        
        if warnings:
            for w in warnings:
                console.print(f"  [yellow]•[/yellow] {w}")
        
        console.print(f"[green]✓[/green] Valid: {scenario_path.name}")
        
    except yaml.YAMLError as e:
        console.print(f"[red]Error:[/red] Invalid YAML: {e}")
        sys.exit(1)


def _find_modeling_dir() -> Path | None:
    """Find the modeling directory."""
    import os
    
    # Check environment variable
    if env_dir := os.environ.get("CRUNCH_MODELING_DIR"):
        path = Path(env_dir)
        if path.exists():
            return path
    
    # Check relative paths
    candidates = [
        Path.cwd() / "modeling",
        Path.cwd().parent / "modeling",
        Path(__file__).parent.parent.parent.parent / "modeling",
    ]
    
    for path in candidates:
        if path.exists() and (path / "crunch_sim").exists():
            return path
    
    return None


def _resolve_scenario(scenario: str, modeling_dir: Path) -> Path | None:
    """Resolve scenario name to file path."""
    # Direct path
    if Path(scenario).exists():
        return Path(scenario)
    
    # Remove .yaml if provided
    name = scenario.removesuffix(".yaml")
    
    # Check scenarios directory
    scenario_path = modeling_dir / "scenarios" / f"{name}.yaml"
    if scenario_path.exists():
        return scenario_path
    
    return None


def _list_available_scenarios(modeling_dir: Path):
    """List available scenarios."""
    scenarios_dir = modeling_dir / "scenarios"
    
    if not scenarios_dir.exists():
        console.print("[yellow]No scenarios directory found[/yellow]")
        return
    
    table = Table(title="Available Scenarios")
    table.add_column("Name", style="cyan")
    table.add_column("File")
    
    for yaml_file in sorted(scenarios_dir.glob("*.yaml")):
        table.add_row(yaml_file.stem, str(yaml_file.name))
    
    console.print(table)


if __name__ == "__main__":
    main()
