# Tokenomics Modeling Notebooks

Interactive Jupyter notebooks for exploring and testing CrunchDAO tokenomics.

## Getting Started

1. **Start Jupyter Lab**:
   ```bash
   cd modeling
   uv run jupyter lab
   ```

### Restarting Kernel
If something goes wrong:
1. Click **Kernel** → **Restart Kernel**
2. Or click **Kernel** → **Restart Kernel and Run All Cells**

## Troubleshooting

### Import Errors
If you see `ModuleNotFoundError`:
```bash
cd modeling
uv sync --reinstall-package crunch-modeling
```

### Kernel Crashes
If the kernel crashes, try running with a smaller simulation (fewer epochs).

Happy modeling! 🚀
