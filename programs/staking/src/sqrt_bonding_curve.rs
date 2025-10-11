use magic_curves::{BondingCurve, OperationSide};

/// A bonding curve that uses the function: y(x) = sqrt(1 + (x/a)^2)
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct SqrtBondingCurve {
    /// Parameter `a` controls the curve's shape.
    pub a: f64,
}

impl SqrtBondingCurve {
    /// Create a new `SqrtBondingCurve`. A divides X and therefore
    /// makes the curve steeper the lower it is.
    pub fn new(a: f64) -> Self {
        Self { a }
    }

    /// Compute the antiderivative of sqrt(1 + (x/a)^2) at point x.
    ///
    /// The antiderivative is given by:
    /// A(x) = (x/2)*sqrt(1+(x/a)^2) + (a/2)*asinh(x/a)
    fn antiderivative(&self, x: f64) -> f64 {
        let u = x / self.a;
        0.5 * (x * (1.0 + u * u).sqrt() + self.a * u.asinh())
    }

    /// Given the current supply (`starting_supply`) and a token budget (`tokens`),
    /// determine approximately how many shares can be bought.
    pub fn calculate_shares_for_tokens(&self, starting_supply: f64, tokens: u64) -> u64 {
        // Start with an initial guess for the number of shares.
        // A simple upper bound is to assume each share costs at least 1 token.
        let tokens_f64 = tokens as f64;
        let mut low = 0.0;
        let mut high = tokens_f64; // This is a rough upper bound.
        let tolerance = 1.0;
        let x0 = starting_supply;

        // Binary search: keep adjusting the bounds until we have a sufficiently accurate answer.
        while high - low > tolerance {
            let mid = (low + high) / 2.0;
            // Calculate the cost to buy `mid` shares.
            let cost = self.antiderivative(x0 + mid) - self.antiderivative(x0);

            // Adjust our search range based on the cost.
            if cost < tokens_f64 {
                low = mid;
            } else {
                high = mid;
            }
        }

        // Return the result, rounded as appropriate.
        low.round() as u64
    }
}

impl BondingCurve<f64> for SqrtBondingCurve {
    /// Calculate the instantaneous price at a given supply.
    ///
    /// This price is given by:
    /// y(x) = sqrt(1 + (x/a)^2)
    fn calculate_price(&self, supply: u64) -> f64 {
        let x = supply as f64;
        (1.0 + (x / self.a).powi(2)).sqrt()
    }

    /// Calculate the total cost (or refund) when adding or removing tokens.
    ///
    /// This is computed by integrating the price function between the start
    /// and end supply. Depending on whether tokens are being added or removed,
    /// the limits of integration are set accordingly.
    fn calculate_price_many(&self, starting_supply: u64, amount: u64, side: OperationSide) -> f64 {
        let x0 = starting_supply as f64;
        let n = amount as f64;

        // Determine the integration bounds based on the operation type.
        let (x_start, x_end) = match side {
            OperationSide::Add => (x0, x0 + n),    // Buying (adding supply)
            OperationSide::Remove => (x0 - n, x0), // Selling (removing supply)
        };

        // The cost is the difference in the antiderivative at the bounds.
        self.antiderivative(x_end) - self.antiderivative(x_start)
    }
}

#[cfg(test)]
mod test {
    use crate::sqrt_bonding_curve::SqrtBondingCurve;
    use magic_curves::{float_to_fixed_point, BondingCurve, OperationSide};

    #[test]
    fn test_antiderivative_at_zero() {
        let a = 2.0;
        let curve = SqrtBondingCurve::new(a);
        let result = curve.antiderivative(0.0);
        assert!(
            (result - 0.0).abs() < 1e-10,
            "Antiderivative at 0 should be 0"
        );
    }

    #[test]
    fn test_derivative_approximation() {
        let a = 2.0;
        let curve = SqrtBondingCurve::new(a);
        let x = 5.0;
        let h = 1e-5;

        // Approximate derivative: (A(x+h) - A(x)) / h
        let derivative_approx = (curve.antiderivative(x + h) - curve.antiderivative(x)) / h;
        let expected = (1.0 + ((x / a).powi(2))).sqrt();

        assert!(
            (derivative_approx - expected).abs() < 1e-5,
            "The numerical derivative should match the expected price function"
        );
    }

    #[test]
    pub fn test_sqrt_price_calculus() {
        let curve = SqrtBondingCurve::new(50000.0);
        let price = curve.calculate_price(50000);
        assert_eq!(price, 1.4142135623730951);
    }

    #[test]
    pub fn test_sqrt_price_calculus_fixed_point() {
        let curve = SqrtBondingCurve::new(50000.0);
        let price = curve.calculate_price(500000);
        assert_eq!(float_to_fixed_point(price, 8), 1004987562);
    }

    #[test]
    pub fn test_sqrt_price_calculus_many_with_calculate_shares_for_tokens() {
        let a = 5_000_000_000_000.0;
        let starting_supply = 0.0;
        let amount_crunch = 5_000_000_000_000 as u64;
        let curve = SqrtBondingCurve::new(a);
        let crunch_tokens_f64 = amount_crunch as f64;
        let shares_bought_u64 = curve.calculate_shares_for_tokens(starting_supply, amount_crunch);

        println!(
            "price quote of {} shares for {} crunch",
            shares_bought_u64, crunch_tokens_f64
        );

        assert_eq!(
            shares_bought_u64, 4463338855176,
            "Buy shares price is wrong"
        );
        let cost_of_shares = curve.calculate_price_many(0, shares_bought_u64, OperationSide::Add);
        print!(
            "real price of {} shares is {}",
            shares_bought_u64, cost_of_shares
        );

        assert_eq!(
            cost_of_shares.round(),
            5000000000000.0,
            "Cost of shares is wrong"
        );
        let payback_for_sell =
            curve.calculate_price_many(shares_bought_u64, shares_bought_u64, OperationSide::Remove);
        assert_eq!(payback_for_sell, cost_of_shares, "Remove price is wrong");
    }

    #[test]
    fn test_zero_amount() {
        let a = 2.0;
        let curve = SqrtBondingCurve::new(a);
        let starting_supply = 100;
        let amount = 0;

        let result_add = curve.calculate_price_many(starting_supply, amount, OperationSide::Add);
        let result_remove =
            curve.calculate_price_many(starting_supply, amount, OperationSide::Remove);

        assert!(
            result_add.abs() < 1e-10,
            "Cost should be zero when amount is zero (Add)"
        );
        assert!(
            result_remove.abs() < 1e-10,
            "Cost should be zero when amount is zero (Remove)"
        );
    }

    #[test]
    fn test_small_interval_linear_approximation() {
        let a = 2.0;
        let curve = SqrtBondingCurve::new(a);
        let x = 7.0;
        let h = 1e-3;

        let cost = curve.antiderivative(x + h) - curve.antiderivative(x);
        let price = (1.0 + ((x / a).powi(2))).sqrt();
        let expected = price * h;

        assert!(
            (cost - expected).abs() < 1e-3,
            "For a small interval, the cost should be approximately the price times the interval"
        );
    }

    #[test]
    fn test_calculate_price_many_remove() {
        let a = 2.0;
        let curve = SqrtBondingCurve::new(a);
        let starting_supply = 10;
        let amount = 5;

        let x0 = starting_supply as f64;
        let x1 = x0 - amount as f64;

        let expected = curve.antiderivative(x0) - curve.antiderivative(x1);
        let result = curve.calculate_price_many(starting_supply, amount, OperationSide::Remove);

        assert!(
            (result - expected).abs() < 1e-10,
            "calculate_price_many (Remove) should equal the difference in antiderivatives"
        );
    }

    #[test]
    fn test_calculate_price_many_add() {
        let a = 2.0;
        let curve = SqrtBondingCurve::new(a);
        let starting_supply = 10;
        let amount = 5;

        let x0 = starting_supply as f64;
        let x1 = x0 + amount as f64;

        let expected = curve.antiderivative(x1) - curve.antiderivative(x0);
        let result = curve.calculate_price_many(starting_supply, amount, OperationSide::Add);

        assert!(
            (result - expected).abs() < 1e-10,
            "calculate_price_many (Add) should equal the difference in antiderivatives"
        );
    }

    #[test]
    fn test_buy_then_sell_same_amount() {
        let a = 5_000_000_000_000.0;
        let curve = SqrtBondingCurve::new(a);
        let starting_supply = 0;
        let amount = 5000000000000;

        // Buying: cost to add 'amount' tokens starting from 'starting_supply'
        let cost_to_buy = curve.calculate_price_many(starting_supply, amount, OperationSide::Add);
        println!("cost_to_buy {}", cost_to_buy);

        // Selling: starting from (starting_supply + amount),
        // removing the same 'amount' of tokens should yield a refund equal to the buying cost.
        let refund_for_sell =
            curve.calculate_price_many(starting_supply + amount, amount, OperationSide::Remove);
        println!("refund_for_sell {}", refund_for_sell);
        // In an ideal system, the cost to buy should match the refund when selling the same amount.
        // Thus, the net cost should be zero.
        assert!(
            (cost_to_buy - refund_for_sell).abs() < 1e-10,
            "Net cost after buying then selling is not zero: cost_to_buy = {}, refund_for_sell = {}",
            cost_to_buy,
            refund_for_sell
        );
    }
}
