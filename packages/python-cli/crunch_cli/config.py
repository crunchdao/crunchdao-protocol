"""
Configuration management for CrunchDAO CLI Python extensions.

This module provides configuration handling that integrates with the main
Node.js CLI, reading from the shared ~/.crunch/config.json and respecting
environment variables set by the parent CLI.
"""

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Literal, Optional

OutputFormat = Literal["json", "table", "yaml"]
Network = Literal["mainnet-beta", "testnet", "devnet", "localhost"]


@dataclass
class CrunchConfig:
    """Configuration for CrunchDAO CLI extensions."""

    network: Network = "devnet"
    wallet: Optional[str] = None
    rpc_url: Optional[str] = None
    output: OutputFormat = "table"
    timeout: int = 60
    verbose: bool = False
    quiet: bool = False
    dry_run: bool = False
    _extra: Dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_file(cls, path: Optional[Path] = None) -> "CrunchConfig":
        """Load configuration from a JSON file."""
        if path is None:
            path = Path.home() / ".crunch" / "config.json"

        config = cls()

        if path.exists():
            try:
                with open(path) as f:
                    data = json.load(f)

                config.network = data.get("network", config.network)
                config.wallet = data.get("wallet")
                config.rpc_url = data.get("rpcUrl") or data.get("url")
                config.output = data.get("output", config.output)
                config.timeout = data.get("timeout", config.timeout)
                config.verbose = data.get("verbose", config.verbose)

                # Store any extra fields
                known_keys = {"network", "wallet", "rpcUrl", "url", "output", "timeout", "verbose"}
                config._extra = {k: v for k, v in data.items() if k not in known_keys}
            except (json.JSONDecodeError, IOError):
                pass  # Use defaults if file is invalid

        return config

    @classmethod
    def from_env(cls, base_config: Optional["CrunchConfig"] = None) -> "CrunchConfig":
        """
        Create config from environment variables.

        Environment variables set by the parent crunch CLI:
        - CRUNCH_NETWORK
        - CRUNCH_WALLET
        - CRUNCH_URL
        - CRUNCH_OUTPUT
        - CRUNCH_VERBOSE
        - CRUNCH_QUIET
        - CRUNCH_DRY_RUN
        - CRUNCH_PARENT (indicates running as extension)
        """
        if base_config is None:
            base_config = cls.from_file()

        config = CrunchConfig(
            network=os.environ.get("CRUNCH_NETWORK", base_config.network),  # type: ignore
            wallet=os.environ.get("CRUNCH_WALLET", base_config.wallet),
            rpc_url=os.environ.get("CRUNCH_URL", base_config.rpc_url),
            output=os.environ.get("CRUNCH_OUTPUT", base_config.output),  # type: ignore
            timeout=base_config.timeout,
            verbose=os.environ.get("CRUNCH_VERBOSE", "0") == "1" or base_config.verbose,
            quiet=os.environ.get("CRUNCH_QUIET", "0") == "1" or base_config.quiet,
            dry_run=os.environ.get("CRUNCH_DRY_RUN", "0") == "1" or base_config.dry_run,
            _extra=base_config._extra,
        )

        return config

    def get_rpc_url(self) -> str:
        """Get the RPC URL for the configured network."""
        if self.rpc_url:
            return self.rpc_url

        rpc_urls = {
            "mainnet-beta": "https://api.mainnet-beta.solana.com",
            "testnet": "https://api.testnet.solana.com",
            "devnet": "https://api.devnet.solana.com",
            "localhost": "http://127.0.0.1:8899",
        }

        return rpc_urls.get(self.network, rpc_urls["devnet"])

    def is_extension(self) -> bool:
        """Check if running as an extension of the main CLI."""
        return os.environ.get("CRUNCH_PARENT") == "1"

    def to_dict(self) -> Dict[str, Any]:
        """Convert config to dictionary."""
        return {
            "network": self.network,
            "wallet": self.wallet,
            "rpc_url": self.rpc_url,
            "output": self.output,
            "timeout": self.timeout,
            "verbose": self.verbose,
            "quiet": self.quiet,
            "dry_run": self.dry_run,
            **self._extra,
        }


# Global config instance
_config: Optional[CrunchConfig] = None


def get_config() -> CrunchConfig:
    """Get the global configuration instance."""
    global _config
    if _config is None:
        _config = CrunchConfig.from_env()
    return _config


def reset_config() -> None:
    """Reset the global configuration instance."""
    global _config
    _config = None
