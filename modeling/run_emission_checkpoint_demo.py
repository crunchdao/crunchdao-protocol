#!/usr/bin/env python3
"""
Run emission checkpoint demonstration scenario.

This demonstrates how coordinators can use emission checkpoints to drain
their accumulated crunch fund balances to distribute to crunchers,
compute providers, and data providers.
"""
from crunch_sim import (
    SimulationEngine,
    plot_simulation_results,
    plot_emission_checkpoints,
    print_summary_stats,
)
import matplotlib.pyplot as plt

def main():
    # Load and run simulation
    print("Loading emission checkpoint demonstration scenario...")
    engine = SimulationEngine(config_path='scenarios/emission_checkpoint_demo.yaml')
    engine.setup()

    print("\n" + engine.get_summary())
    print("\nRunning simulation...")

    # Run simulation
    df = engine.run()

    print("\n✓ Simulation complete!")

    # Get coordinator names
    coordinator_names = [coord['name'] for coord in engine.coordinators]

    # Print statistics
    print_summary_stats(df, coordinator_names)

    # Print emission checkpoint details
    print("\n" + "=" * 80)
    print("EMISSION CHECKPOINT DETAILS")
    print("=" * 80)

    if len(engine.emission_checkpoints) > 0:
        for checkpoint in engine.emission_checkpoints:
            coord_name = coordinator_names[checkpoint.coordinator_index]
            print(f"\nEpoch {checkpoint.epoch}: {coord_name}")
            print(f"  Total drained:       {checkpoint.total_amount:>15,}")
            print(f"  Crunchers:           {len(checkpoint.crunchers):>15}")
            if len(checkpoint.crunchers) > 0:
                total_cruncher = sum(c.reward for c in checkpoint.crunchers)
                print(f"    Total to crunchers:  {total_cruncher:>13,}")
            print(f"  Compute Providers:   {len(checkpoint.compute_providers):>15}")
            if len(checkpoint.compute_providers) > 0:
                total_compute = sum(c.reward for c in checkpoint.compute_providers)
                print(f"    Total to compute:    {total_compute:>13,}")
            print(f"  Data Providers:      {len(checkpoint.data_providers):>15}")
            if len(checkpoint.data_providers) > 0:
                total_data = sum(d.reward for d in checkpoint.data_providers)
                print(f"    Total to data:       {total_data:>13,}")

        print("\n" + "=" * 80)
        print(f"Total Checkpoints Created: {len(engine.emission_checkpoints)}")
    else:
        print("\nNo emission checkpoints were created during the simulation.")

    print("=" * 80)

    # Create plots
    print("\nGenerating plots...")

    ## Main simulation results
    #fig1, _ = plot_simulation_results(df, coordinator_names,
    #                                  title="Emission Checkpoint Demo - Overview")
    ##fig1.savefig('plots/emission_checkpoint_overview.png', dpi=150, bbox_inches='tight')
    #print("  ✓ Saved plots/emission_checkpoint_overview.png")
#
    ## Detailed emission checkpoint analysis
    #fig2, _ = plot_emission_checkpoints(df, coordinator_names,
    #                                    title="Emission Checkpoint Analysis")
    #if fig2 is not None:
    #    #fig2.savefig('plots/emission_checkpoint_analysis.png', dpi=150, bbox_inches='tight')
    #    print("  ✓ Saved plots/emission_checkpoint_analysis.png")
#
    #print("\n✓ All done! Check the plots/ directory for visualizations.")

    # Show plots
    #plt.show()

if __name__ == "__main__":
    main()
