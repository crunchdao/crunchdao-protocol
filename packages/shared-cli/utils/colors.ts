import chalk from "chalk";

// Brand colors - using CrunchDAO brand orange
export const orange = chalk.hex("#eb6924"); // hsl(21, 83%, 53%) - table headers, labels
export const green = chalk.hex("#0da54f"); // hsl(146, 85%, 35%) - success
export const lightOrange = chalk.hex("#fad2ba"); // very light orange for commands/flags

// Semantic color exports
export const colors = {
  orange,
  green,
  lightOrange,
  success: green,
  heading: orange,
  header: orange, // For table headers
  label: orange, // For field labels
  command: lightOrange,
};

// Convenience function for table headers
export const tableHeader = orange;
