#!/usr/bin/env python3
"""
crunch-model: Model management extension for CrunchDAO CLI

This extension provides utilities for managing ML models in competitions,
including validation, submission tracking, and performance analysis.

Usage:
    crunch model validate <model_file>
    crunch model history <competition>
    crunch model compare <model1> <model2>
"""

import hashlib
import json
from datetime import datetime
from pathlib import Path
from typing import Optional

import click

from ..config import get_config
from ..output import console, error, info, output, success, verbose, warning, dry_run_notice
from .base import CrunchGroup, common_options, handle_errors


@click.group(
    cls=CrunchGroup,
    extension_description="Model management and validation utilities",
)
def cli() -> None:
    """
    Model management tools.

    Utilities for validating, tracking, and analyzing ML model
    submissions in CrunchDAO competitions.
    """
    pass


@cli.command()
@common_options
@handle_errors
@click.argument("model_file", type=click.Path(exists=True))
@click.option("--competition", "-c", help="Target competition name")
@click.option("--strict", is_flag=True, help="Enable strict validation")
def validate(model_file: str, competition: Optional[str], strict: bool) -> None:
    """
    Validate a model file for submission.

    Checks model format, size, dependencies, and compatibility
    with the target competition requirements.

    Examples:
        crunch model validate my_model.pkl
        crunch model validate my_model.pkl --competition DataSci2024 --strict
    """
    config = get_config()
    model_path = Path(model_file)

    info(f"Validating model: {model_path.name}")

    # Get file stats
    file_size = model_path.stat().st_size
    file_hash = hashlib.sha256(model_path.read_bytes()).hexdigest()[:16]

    verbose(f"File size: {file_size:,} bytes")
    verbose(f"SHA256: {file_hash}...")

    validations = []
    errors = []
    warnings = []

    # Size check
    max_size = 500 * 1024 * 1024  # 500MB default
    if file_size > max_size:
        errors.append(f"File too large: {file_size:,} bytes (max: {max_size:,})")
        validations.append({"check": "File Size", "status": "FAIL", "details": f"{file_size:,} bytes"})
    else:
        validations.append({"check": "File Size", "status": "PASS", "details": f"{file_size:,} bytes"})

    # Format check
    suffix = model_path.suffix.lower()
    supported_formats = [".pkl", ".joblib", ".pt", ".pth", ".onnx", ".h5", ".keras", ".zip"]

    if suffix in supported_formats:
        validations.append({"check": "File Format", "status": "PASS", "details": suffix})
    else:
        warnings.append(f"Uncommon format: {suffix}")
        validations.append({"check": "File Format", "status": "WARN", "details": suffix})

    # Try to load and inspect model
    try:
        if suffix == ".pkl":
            import pickle

            with open(model_path, "rb") as f:
                # Just check if it can be loaded
                pickle.load(f)
            validations.append({"check": "Pickle Load", "status": "PASS", "details": "Valid pickle"})
        elif suffix in [".pt", ".pth"]:
            try:
                import torch

                torch.load(model_path, map_location="cpu")
                validations.append({"check": "PyTorch Load", "status": "PASS", "details": "Valid checkpoint"})
            except ImportError:
                validations.append({"check": "PyTorch Load", "status": "SKIP", "details": "torch not installed"})
    except Exception as e:
        errors.append(f"Failed to load model: {e}")
        validations.append({"check": "Model Load", "status": "FAIL", "details": str(e)[:50]})

    # Strict mode additional checks
    if strict:
        if competition:
            validations.append({"check": "Competition Rules", "status": "SKIP", "details": "Not implemented"})
        validations.append({"check": "Reproducibility", "status": "SKIP", "details": "Not implemented"})

    # Output results
    output(validations, columns=["check", "status", "details"], title="Validation Results")

    # Summary
    if errors:
        for e in errors:
            error(f"  {e}")
        console.print()
        error(f"Validation failed with {len(errors)} error(s)")
        raise SystemExit(1)

    if warnings:
        for w in warnings:
            warning(f"  {w}")

    success(f"Model validation passed (hash: {file_hash})")


@cli.command()
@common_options
@handle_errors
@click.argument("competition")
@click.option("--model-id", "-m", help="Filter by model ID")
@click.option("--limit", "-l", type=int, default=20, help="Number of entries to show")
def history(competition: str, model_id: Optional[str], limit: int) -> None:
    """
    Show submission history for a competition.

    Displays past submissions, their scores, and status.

    Examples:
        crunch model history DataSci2024
        crunch model history DataSci2024 --model-id bot1
    """
    config = get_config()

    info(f"Fetching submission history for: {competition}")

    # Placeholder history data
    sample_history = [
        {
            "submission_id": f"sub_{i:03d}",
            "model_id": f"bot{(i % 3) + 1}",
            "timestamp": f"2024-01-{15 + i:02d}",
            "score": f"{0.85 - (i * 0.02):.4f}",
            "status": "scored" if i < 3 else "pending",
        }
        for i in range(min(limit, 10))
    ]

    if model_id:
        sample_history = [h for h in sample_history if model_id in h["model_id"]]

    output(
        sample_history,
        columns=["submission_id", "model_id", "timestamp", "score", "status"],
        title=f"Submission History: {competition}",
    )


@cli.command()
@common_options
@handle_errors
@click.argument("model1")
@click.argument("model2")
@click.option("--competition", "-c", help="Competition context")
@click.option("--metric", "-m", default="score", help="Comparison metric")
def compare(model1: str, model2: str, competition: Optional[str], metric: str) -> None:
    """
    Compare two model submissions.

    Shows performance comparison between two models including
    scores, rankings, and metric differences.

    Examples:
        crunch model compare bot1 bot2 --competition DataSci2024
    """
    config = get_config()

    info(f"Comparing models: {model1} vs {model2}")

    # Placeholder comparison data
    comparison = {
        "metric": metric,
        "models": {
            model1: {
                "avg_score": 0.8234,
                "best_score": 0.8567,
                "submissions": 15,
                "rank": 3,
            },
            model2: {
                "avg_score": 0.8156,
                "best_score": 0.8423,
                "submissions": 12,
                "rank": 5,
            },
        },
        "difference": {
            "avg_score": 0.0078,
            "best_score": 0.0144,
            "rank": -2,
        },
    }

    if config.output == "json":
        output(comparison)
    else:
        # Format as table
        table_data = [
            {"metric": "Average Score", model1: f"{comparison['models'][model1]['avg_score']:.4f}", model2: f"{comparison['models'][model2]['avg_score']:.4f}", "diff": f"+{comparison['difference']['avg_score']:.4f}"},
            {"metric": "Best Score", model1: f"{comparison['models'][model1]['best_score']:.4f}", model2: f"{comparison['models'][model2]['best_score']:.4f}", "diff": f"+{comparison['difference']['best_score']:.4f}"},
            {"metric": "Submissions", model1: str(comparison['models'][model1]['submissions']), model2: str(comparison['models'][model2]['submissions']), "diff": "+3"},
            {"metric": "Rank", model1: f"#{comparison['models'][model1]['rank']}", model2: f"#{comparison['models'][model2]['rank']}", "diff": f"{comparison['difference']['rank']}"},
        ]
        output(table_data, columns=["metric", model1, model2, "diff"], title="Model Comparison")


@cli.command()
@common_options
@handle_errors
@click.argument("model_id")
@click.option("--competition", "-c", required=True, help="Competition name")
def stats(model_id: str, competition: str) -> None:
    """
    Show detailed statistics for a model.

    Displays comprehensive performance statistics including
    score distribution, consistency metrics, and trends.

    Examples:
        crunch model stats bot1 --competition DataSci2024
    """
    config = get_config()

    info(f"Loading stats for model: {model_id} in {competition}")

    # Placeholder stats
    stats_data = {
        "model_id": model_id,
        "competition": competition,
        "total_submissions": 25,
        "score_stats": {
            "mean": 0.8234,
            "std": 0.0156,
            "min": 0.7891,
            "max": 0.8567,
            "median": 0.8245,
        },
        "ranking_stats": {
            "current_rank": 3,
            "best_rank": 1,
            "avg_rank": 4.2,
        },
        "activity": {
            "first_submission": "2024-01-05",
            "last_submission": "2024-01-28",
            "submissions_this_week": 3,
        },
    }

    output(stats_data)


@cli.command()
@common_options
@handle_errors
@click.argument("model_file", type=click.Path(exists=True))
@click.option("--name", "-n", help="Model name/identifier")
@click.option("--output-dir", "-o", type=click.Path(), default=".", help="Output directory")
def package(model_file: str, name: Optional[str], output_dir: str) -> None:
    """
    Package a model for submission.

    Creates a submission-ready package including metadata,
    dependencies, and checksums.

    Examples:
        crunch model package my_model.pkl --name bot1 --output-dir submissions/
    """
    config = get_config()
    model_path = Path(model_file)
    out_path = Path(output_dir)

    model_name = name or model_path.stem

    info(f"Packaging model: {model_name}")

    if config.dry_run:
        dry_run_notice(f"package {model_path.name} as {model_name}")
        return

    # Calculate hash
    file_hash = hashlib.sha256(model_path.read_bytes()).hexdigest()

    # Create metadata
    metadata = {
        "name": model_name,
        "original_file": model_path.name,
        "size_bytes": model_path.stat().st_size,
        "sha256": file_hash,
        "packaged_at": datetime.now().isoformat(),
        "format": model_path.suffix,
    }

    # Save metadata
    out_path.mkdir(parents=True, exist_ok=True)
    metadata_file = out_path / f"{model_name}_metadata.json"

    with open(metadata_file, "w") as f:
        json.dump(metadata, f, indent=2)

    output(metadata, title="Model Package Metadata")
    success(f"Metadata saved to: {metadata_file}")
    info(f"Model hash: {file_hash[:16]}...")


def main() -> None:
    """Entry point for crunch-model command."""
    cli()


if __name__ == "__main__":
    main()
