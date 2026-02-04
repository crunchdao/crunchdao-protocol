"""
Output formatting utilities for CrunchDAO CLI Python extensions.

Provides consistent output formatting across all Python extensions,
supporting JSON, YAML, and table formats.
"""

import json
import sys
from typing import Any, Dict, List, Optional, Union

import yaml
from rich.console import Console
from rich.table import Table
from rich.json import JSON
from rich.panel import Panel
from rich.syntax import Syntax

from .config import get_config

# Global console instance
console = Console()


def print_json(data: Any, indent: int = 2) -> None:
    """Print data as formatted JSON."""
    config = get_config()

    if config.quiet:
        # In quiet mode, just output raw JSON
        print(json.dumps(data, indent=indent, default=str))
    else:
        # Use rich for pretty JSON
        json_str = json.dumps(data, indent=indent, default=str)
        console.print(JSON(json_str))


def print_yaml(data: Any) -> None:
    """Print data as formatted YAML."""
    config = get_config()

    yaml_str = yaml.dump(data, default_flow_style=False, allow_unicode=True)

    if config.quiet:
        print(yaml_str)
    else:
        syntax = Syntax(yaml_str, "yaml", theme="monokai")
        console.print(syntax)


def print_table(
    data: List[Dict[str, Any]],
    columns: Optional[List[str]] = None,
    title: Optional[str] = None,
    show_header: bool = True,
) -> None:
    """
    Print data as a formatted table.

    Args:
        data: List of dictionaries to display
        columns: Optional list of column names (defaults to all keys)
        title: Optional table title
        show_header: Whether to show the header row
    """
    config = get_config()

    if not data:
        if not config.quiet:
            console.print("[dim]No data to display[/dim]")
        return

    # Determine columns from data if not provided
    if columns is None:
        columns = list(data[0].keys())

    if config.quiet:
        # In quiet mode, use simple tab-separated output
        if show_header:
            print("\t".join(columns))
        for row in data:
            print("\t".join(str(row.get(col, "")) for col in columns))
    else:
        # Use rich for pretty table
        table = Table(title=title, show_header=show_header)

        for col in columns:
            table.add_column(col, style="cyan")

        for row in data:
            table.add_row(*[str(row.get(col, "")) for col in columns])

        console.print(table)


def output(
    data: Any,
    format: Optional[str] = None,
    columns: Optional[List[str]] = None,
    title: Optional[str] = None,
) -> None:
    """
    Output data in the configured format.

    Args:
        data: Data to output
        format: Output format override (json, yaml, table)
        columns: Column names for table format
        title: Title for table format
    """
    config = get_config()
    fmt = format or config.output

    if fmt == "json":
        print_json(data)
    elif fmt == "yaml":
        print_yaml(data)
    else:  # table
        if isinstance(data, list):
            print_table(data, columns=columns, title=title)
        elif isinstance(data, dict):
            # Convert single dict to table format
            print_table([data], columns=columns, title=title)
        else:
            # For other types, fall back to JSON
            print_json(data)


def success(message: str) -> None:
    """Print a success message."""
    config = get_config()
    if not config.quiet:
        console.print(f"[green]✓[/green] {message}")


def error(message: str) -> None:
    """Print an error message."""
    console.print(f"[red]✗[/red] {message}", file=sys.stderr)


def warning(message: str) -> None:
    """Print a warning message."""
    config = get_config()
    if not config.quiet:
        console.print(f"[yellow]⚠[/yellow] {message}")


def info(message: str) -> None:
    """Print an info message."""
    config = get_config()
    if not config.quiet:
        console.print(f"[blue]ℹ[/blue] {message}")


def verbose(message: str) -> None:
    """Print a verbose message (only if verbose mode is enabled)."""
    config = get_config()
    if config.verbose:
        console.print(f"[dim]{message}[/dim]")


def dry_run_notice(action: str) -> None:
    """Print a dry-run notice."""
    config = get_config()
    if config.dry_run:
        console.print(f"[yellow]DRY RUN:[/yellow] Would {action}")
