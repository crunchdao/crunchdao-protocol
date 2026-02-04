#!/usr/bin/env python3
"""
crunch-simulate: Tokenomics simulation extension for CrunchDAO CLI

This extension provides simulation capabilities for testing tokenomics
scenarios using the modeling tools from the modeling/ directory.

Usage:
    crunch simulate run <scenario.yaml>
    crunch simulate list-scenarios
    crunch simulate validate <scenario.yaml>
"""

import sys
from pathlib import Path
from typing import Optional

import click
import yaml

from ..config import get_config
from ..output import console, error, info, output, success, verbose, warning, dry_run_notice
from .base import CrunchGroup, common_options, handle_errors


@click.group(
    cls=CrunchGroup,
    extension_description="Run tokenomics simulations and scenario analysis",
)
def cli() -> None:
    """
    Tokenomics simulation tools.

    Run simulations to analyze emission schedules, staking dynamics,
    and protocol economics.
    """
    pass


@cli.command()
@common_options
@handle_errors
@click.argument("scenario_file", type=click.Path(exists=True))
@click.option("--weeks", "-w", type=int, default=52, help="Number of weeks to simulate")
@click.option("--output-dir", "-d", type=click.Path(), help="Output directory for results")
@click.option("--plot", "-p", is_flag=True, help="Generate plots")
@click.option("--seed", "-s", type=int, help="Random seed for reproducibility")
def run(
    scenario_file: str,
    weeks: int,
    output_dir: Optional[str],
    plot: bool,
    seed: Optional[int],
) -> None:
    """
    Run a tokenomics simulation from a scenario file.

    SCENARIO_FILE is a YAML file defining the simulation parameters
    including coordinators, stakers, emission schedules, etc.

    Example:
        crunch simulate run scenarios/baseline.yaml --weeks 104 --plot
    """
    config = get_config()
    scenario_path = Path(scenario_file)

    info(f"Loading scenario from {scenario_path}")

    with open(scenario_path) as f:
        scenario = yaml.safe_load(f)

    scenario_name = scenario.get("name", scenario_path.stem)
    verbose(f"Scenario: {scenario_name}")
    verbose(f"Description: {scenario.get('description', 'N/A')}")

    if config.dry_run:
        dry_run_notice(f"simulate {scenario_name} for {weeks} weeks")
        output(
            {
                "scenario": scenario_name,
                "weeks": weeks,
                "output_dir": output_dir or "default",
                "plot": plot,
                "seed": seed,
            }
        )
        return

    # TODO: Import and use the actual simulation engine from modeling/
    # For now, provide a stub that shows the structure

    try:
        # Try to import the simulation engine
        try:
            from crunch_sim import run_simulation, Scenario
        except ImportError:
            warning("Simulation engine not available. Install from modeling/ directory.")
            warning("Run: cd modeling && pip install -e .")

            # Show what would be simulated
            info(f"Would simulate scenario '{scenario_name}' for {weeks} weeks")

            if "coordinators" in scenario:
                info(f"  Coordinators: {len(scenario['coordinators'])}")
            if "stakers" in scenario:
                info(f"  Stakers: {len(scenario['stakers'])}")
            if "emissions" in scenario:
                info(f"  Emission config: {scenario['emissions']}")

            return

        # Run the actual simulation
        sim_scenario = Scenario.from_dict(scenario)
        results = run_simulation(sim_scenario, weeks=weeks, seed=seed)

        # Output results
        if config.output == "json":
            output(results.to_dict())
        else:
            info(f"Simulation completed: {scenario_name}")
            output(
                [
                    {"metric": "Total Emissions", "value": f"{results.total_emissions:,.0f}"},
                    {"metric": "Final Total Stake", "value": f"{results.final_total_stake:,.0f}"},
                    {"metric": "Average APR", "value": f"{results.average_apr:.2%}"},
                    {"metric": "Weeks Simulated", "value": str(weeks)},
                ],
                title="Simulation Results",
            )

        # Save results
        if output_dir:
            output_path = Path(output_dir)
            output_path.mkdir(parents=True, exist_ok=True)
            results.save(output_path / f"{scenario_name}_results.json")
            success(f"Results saved to {output_path}")

        # Generate plots
        if plot:
            try:
                results.plot(output_dir=output_dir)
                success("Plots generated")
            except Exception as e:
                warning(f"Could not generate plots: {e}")

    except Exception as e:
        error(f"Simulation failed: {e}")
        raise


@cli.command("list")
@common_options
@handle_errors
@click.option(
    "--dir",
    "-d",
    "directory",
    type=click.Path(exists=True),
    default="scenarios",
    help="Directory to search for scenarios",
)
def list_scenarios(directory: str) -> None:
    """
    List available scenario files.

    Searches the specified directory for YAML scenario files.
    """
    config = get_config()
    scenarios_dir = Path(directory)

    if not scenarios_dir.exists():
        warning(f"Directory not found: {directory}")
        return

    scenarios = []
    for path in scenarios_dir.glob("**/*.yaml"):
        try:
            with open(path) as f:
                data = yaml.safe_load(f)
                scenarios.append(
                    {
                        "file": str(path.relative_to(scenarios_dir)),
                        "name": data.get("name", path.stem),
                        "description": data.get("description", "")[:50] + "..."
                        if data.get("description", "")
                        else "No description",
                    }
                )
        except Exception:
            scenarios.append(
                {"file": str(path.relative_to(scenarios_dir)), "name": "Error", "description": "Could not parse"}
            )

    if not scenarios:
        info(f"No scenario files found in {directory}")
        return

    output(scenarios, columns=["file", "name", "description"], title="Available Scenarios")


@cli.command()
@common_options
@handle_errors
@click.argument("scenario_file", type=click.Path(exists=True))
def validate(scenario_file: str) -> None:
    """
    Validate a scenario file.

    Checks the scenario file for required fields, valid values,
    and consistency.
    """
    config = get_config()
    scenario_path = Path(scenario_file)

    info(f"Validating scenario: {scenario_path}")

    with open(scenario_path) as f:
        scenario = yaml.safe_load(f)

    errors: list[str] = []
    warnings: list[str] = []

    # Check required fields
    if "name" not in scenario:
        warnings.append("Missing 'name' field")

    if "coordinators" not in scenario:
        errors.append("Missing 'coordinators' section")
    elif not scenario["coordinators"]:
        warnings.append("No coordinators defined")

    # Check coordinator fields
    for i, coord in enumerate(scenario.get("coordinators", [])):
        if "pubkey" not in coord:
            errors.append(f"Coordinator {i}: missing 'pubkey'")
        if "name" not in coord:
            warnings.append(f"Coordinator {i}: missing 'name'")

    # Check emissions config
    if "emissions" in scenario:
        emissions = scenario["emissions"]
        if emissions.get("weekly_amount", 0) <= 0:
            errors.append("Emissions: weekly_amount must be positive")

    # Output results
    if errors:
        for e in errors:
            error(f"  {e}")
        console.print()
        error(f"Validation failed with {len(errors)} error(s)")
        sys.exit(1)

    if warnings:
        for w in warnings:
            warning(f"  {w}")

    success(f"Scenario is valid (with {len(warnings)} warning(s))")


def main() -> None:
    """Entry point for crunch-simulate command."""
    cli()


if __name__ == "__main__":
    main()
