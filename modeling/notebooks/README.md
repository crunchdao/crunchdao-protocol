# Tokenomics Modeling Notebooks

Interactive Jupyter notebooks for exploring and testing CrunchDAO tokenomics.

## Getting Started

1. **Start Jupyter Lab**:
   ```bash
   cd modeling
   uv run jupyter lab
   ```

2. **Open a notebook** from the file browser on the left

3. **Run cells** using Shift+Enter or the ▶️ button

## Available Notebooks

### 📊 emission_checkpoints_demo.ipynb
**Interactive tutorial for emission checkpoints**

Test and visualize how coordinators distribute accumulated funds to ecosystem participants.

**What you'll learn:**
- Create and examine emission checkpoints
- Run simulations with checkpoint draining strategies
- Analyze distribution patterns (crunchers, compute, data providers)
- Compare different draining strategies (aggressive vs conservative)
- Visualize checkpoint impacts on fund balances

**Use cases:**
- Understanding checkpoint mechanics
- Testing different drain frequencies and percentages
- Analyzing distribution fairness
- Modeling real-world coordinator behavior

**Estimated time:** 15-20 minutes

## Quick Tips

### Running Cells
- **Shift+Enter**: Run current cell and move to next
- **Ctrl+Enter**: Run current cell and stay
- **Alt+Enter**: Run current cell and insert new cell below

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
