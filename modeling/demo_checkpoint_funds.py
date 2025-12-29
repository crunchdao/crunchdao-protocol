#!/usr/bin/env python3
"""
Demonstrate emission checkpoint fund spending with detailed logging and graphs
"""
import matplotlib.pyplot as plt
from crunch_sim import SimulationEngine

# Run simulation
print("=" * 80)
print("EMISSION CHECKPOINT DEMONSTRATION")
print("=" * 80)

engine = SimulationEngine(config_path='scenarios/emission_checkpoint_demo.yaml')
engine.setup()

print(f"\nCoordinators:")
for i, coord in enumerate(engine.coordinators):
    print(f"  {i}. {coord['name']}")

print("\nRunning simulation...")
df = engine.run()

# Show checkpoint summary
print("\n" + "=" * 80)
print("CHECKPOINT ACTIVITY SUMMARY")
print("=" * 80)

coordinator_names = [coord['name'] for coord in engine.coordinators]
checkpoints_by_coord = {i: [] for i in range(len(engine.coordinators))}

for checkpoint in engine.emission_checkpoints:
    checkpoints_by_coord[checkpoint.coordinator_index].append(checkpoint)

for coord_idx, checkpoints in checkpoints_by_coord.items():
    if len(checkpoints) > 0:
        total_drained = sum(c.total_amount for c in checkpoints)
        print(f"\n{coordinator_names[coord_idx]}:")
        print(f"  Checkpoints created:  {len(checkpoints)}")
        print(f"  Total funds drained:  {total_drained:,}")
        print(f"  Average per drain:    {total_drained // len(checkpoints):,}")

        # Show first and last checkpoint epochs
        epochs = [c.epoch for c in checkpoints]
        print(f"  First checkpoint:     Epoch {min(epochs)}")
        print(f"  Last checkpoint:      Epoch {max(epochs)}")

# Create visualization
print("\n" + "=" * 80)
print("GENERATING VISUALIZATIONS")
print("=" * 80)

fig, axes = plt.subplots(2, 2, figsize=(15, 10))
fig.suptitle('Emission Checkpoint Fund Spending', fontsize=16, fontweight='bold')

# Plot 1: Crunch Fund Balances Over Time
ax = axes[0, 0]
for i in range(len(engine.coordinators)):
    ax.plot(df['week'], df[f'coord{i}_fund_crunch_balance'],
            label=coordinator_names[i], linewidth=2)
ax.set_xlabel('Week')
ax.set_ylabel('Crunch Balance')
ax.set_title('Crunch Fund Balances Over Time')
ax.legend()
ax.grid(True, alpha=0.3)

# Plot 2: Checkpoint Drains Per Epoch
ax = axes[0, 1]
for i in range(len(engine.coordinators)):
    ax.plot(df['week'], df[f'coord{i}_checkpoint_drains'],
            label=coordinator_names[i], linewidth=2)
ax.set_xlabel('Week')
ax.set_ylabel('Funds Drained')
ax.set_title('Checkpoint Drains Per Epoch')
ax.legend()
ax.grid(True, alpha=0.3)

# Plot 3: Checkpoint Events
ax = axes[1, 0]
for coord_idx, checkpoints in checkpoints_by_coord.items():
    if len(checkpoints) > 0:
        epochs = [c.epoch for c in checkpoints]
        amounts = [c.total_amount for c in checkpoints]
        ax.scatter([e / 7 for e in epochs], amounts,
                  label=coordinator_names[coord_idx], s=100, alpha=0.6)
ax.set_xlabel('Week')
ax.set_ylabel('Amount Drained')
ax.set_title('Checkpoint Drains')
ax.legend()
ax.grid(True, alpha=0.3)

# Plot 4: Cumulative Funds Drained
ax = axes[1, 1]
for coord_idx, checkpoints in checkpoints_by_coord.items():
    if len(checkpoints) > 0:
        epochs = [c.epoch for c in checkpoints]
        amounts = [c.total_amount for c in checkpoints]
        cumulative = []
        total = 0
        for amt in amounts:
            total += amt
            cumulative.append(total)
        ax.plot([e / 7 for e in epochs], cumulative,
               label=coordinator_names[coord_idx], linewidth=2, marker='o')
ax.set_xlabel('Week')
ax.set_ylabel('Cumulative Drained')
ax.set_title('Cumulative Checkpoint Drains')
ax.legend()
ax.grid(True, alpha=0.3)

plt.tight_layout()
plt.savefig('emission_checkpoint_demo.png', dpi=150, bbox_inches='tight')
print(f"\n✓ Saved visualization to: emission_checkpoint_demo.png")

# Detailed fund balance table
print("\n" + "=" * 80)
print("CRUNCH FUND BALANCE PROGRESSION (Every 7 Epochs)")
print("=" * 80)
print(f"{'Epoch':<8} {'Week':<8} ", end='')
for name in coordinator_names:
    print(f"{name[:15]:<18}", end='')
print()
print("-" * 80)

for i in range(0, len(df), 7):
    row = df.iloc[i]
    print(f"{int(row['epoch']):<8} {row['week']:<8.1f} ", end='')
    for j in range(len(engine.coordinators)):
        balance = row[f'coord{j}_fund_crunch_balance']
        print(f"{balance:>17,} ", end='')
    print()

print("\n" + "=" * 80)
print("✓ DEMONSTRATION COMPLETE")
print("=" * 80)
print(f"\nTotal checkpoints created: {len(engine.emission_checkpoints)}")
print(f"Total simulation epochs:   {len(df)}")
print(f"Plot saved to:             emission_checkpoint_demo.png")
