"""
Base command utilities for CrunchDAO CLI Python extensions.

Provides common decorators and utilities for creating extension commands.
"""

import functools
import json
import sys
from typing import Any, Callable, TypeVar

import click

from ..config import CrunchConfig, get_config, reset_config
from ..output import console, error, verbose

F = TypeVar("F", bound=Callable[..., Any])


def extension_info(description: str) -> str:
    """
    Generate extension info JSON for the parent CLI.

    The parent CLI can call the extension with --crunch-extension-info
    to get metadata about the extension.
    """
    return json.dumps({"description": description})


class CrunchGroup(click.Group):
    """Custom click Group that handles extension info requests."""

    def __init__(self, *args: Any, extension_description: str = "", **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self.extension_description = extension_description

    def main(self, *args: Any, **kwargs: Any) -> Any:
        # Check for extension info request
        if "--crunch-extension-info" in sys.argv:
            print(extension_info(self.extension_description))
            sys.exit(0)
        return super().main(*args, **kwargs)


def common_options(func: F) -> F:
    """
    Decorator that adds common CLI options to a command.

    These options mirror the global options from the main crunch CLI
    and can override environment variables.
    """

    @click.option(
        "-n",
        "--network",
        type=click.Choice(["mainnet-beta", "testnet", "devnet", "localhost"]),
        help="Solana network to use",
    )
    @click.option("-w", "--wallet", type=click.Path(exists=True), help="Path to wallet keypair")
    @click.option("-u", "--url", help="Custom RPC URL")
    @click.option(
        "-o",
        "--output",
        type=click.Choice(["json", "table", "yaml"]),
        help="Output format",
    )
    @click.option("-v", "--verbose", is_flag=True, help="Show verbose output")
    @click.option("-q", "--quiet", is_flag=True, help="Suppress non-essential output")
    @click.option("--dry-run", is_flag=True, help="Preview without executing")
    @click.pass_context
    @functools.wraps(func)
    def wrapper(ctx: click.Context, **kwargs: Any) -> Any:
        # Reset and rebuild config with CLI overrides
        reset_config()
        config = get_config()

        # Apply CLI overrides
        if kwargs.get("network"):
            config.network = kwargs["network"]
        if kwargs.get("wallet"):
            config.wallet = kwargs["wallet"]
        if kwargs.get("url"):
            config.rpc_url = kwargs["url"]
        if kwargs.get("output"):
            config.output = kwargs["output"]
        if kwargs.get("verbose"):
            config.verbose = True
        if kwargs.get("quiet"):
            config.quiet = True
        if kwargs.get("dry_run"):
            config.dry_run = True

        # Store config in context for access by commands
        ctx.ensure_object(dict)
        ctx.obj["config"] = config

        # Remove common options from kwargs before calling the function
        common_keys = {"network", "wallet", "url", "output", "verbose", "quiet", "dry_run"}
        filtered_kwargs = {k: v for k, v in kwargs.items() if k not in common_keys}

        verbose(f"Config: network={config.network}, rpc_url={config.get_rpc_url()}")

        return ctx.invoke(func, **filtered_kwargs)

    return wrapper  # type: ignore


def handle_errors(func: F) -> F:
    """
    Decorator that provides consistent error handling for commands.
    """

    @functools.wraps(func)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        try:
            return func(*args, **kwargs)
        except click.ClickException:
            raise
        except KeyboardInterrupt:
            console.print("\n[yellow]Operation cancelled[/yellow]")
            sys.exit(130)
        except Exception as e:
            config = get_config()
            error(str(e))
            if config.verbose:
                import traceback

                console.print_exception()
            sys.exit(1)

    return wrapper  # type: ignore
