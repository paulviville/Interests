/**
 * Loan maths. No DOM access, so it can be tested with Node.
 *
 * Conventions
 * - A date is a single integer: year * 12 + month (0-11).
 * - `loan.start` is the month of the first payment.
 * - Monthly rate = yearly rate / 12.
 * - A rate change applies from the payment of its month onwards.
 * - A change either recomputes the payment and keeps the end date (mode "payment"),
 *   or keeps the payment and moves the end date (mode "duration").
 * - An early repayment is made right after the regular payment of its month,
 *   so it changes the payments from the following month.
 * - Penalty = 6 months of interest on the amount repaid, paid on top of it.
 *
 * loan:   { amount, months, rate (% per year), start, changes: [ change ] }
 * change: { id, type: "repay", at, amount, penalty: boolean, mode: "payment" | "duration" }
 *      or { id, type: "rate", at, rate, mode: "payment" | "duration" }
 */
( function ( ) {
	const PENALTY_MONTHS = 6;
	const EPSILON = 1e-6;
	const MAX_LENGTH = 1200; // a rate increase cannot stretch a loan beyond 100 years

	/** Constant payment that clears `balance` in `months` payments */
	function annuity ( balance, monthlyRate, months ) {
		if ( monthlyRate === 0 ) return balance / months;
		return balance * monthlyRate / -Math.expm1( -months * Math.log1p( monthlyRate ) );
	}

	/** Number of payments needed to clear `balance`; the last one may be smaller */
	function paymentsNeeded ( balance, monthlyRate, payment ) {
		const n = monthlyRate === 0
			? balance / payment
			: -Math.log1p( -balance * monthlyRate / payment ) / Math.log1p( monthlyRate );
		return Math.max( 1, Math.ceil( n - EPSILON ) );
	}

	/**
	 * Month by month schedule.
	 * Each row holds the situation after its payment; `interestLeft` is the interest of all later rows.
	 * `applied` maps the id of each change that took effect to
	 * { amount, penalty } for a repayment, { raised, forced } for a rate:
	 * `raised` if the rate went up, `forced` if the payment could not be kept and was recomputed.
	 */
	function simulate ( loan ) {
		const changes = loan.changes ?? [ ];
		const rows = [ ];
		const applied = { };
		let balance = loan.amount;
		let yearlyRate = loan.rate;
		let r = yearlyRate / 1200;
		let end = loan.months;
		let payment = annuity( balance, r, end );

		for ( let k = 0; k < end && balance > 0; ++k ) {
			const at = loan.start + k;
			const current = changes.filter( c => c.at === at );

			for ( const change of current.filter( c => c.type === "rate" ) ) {
				const raised = change.rate > yearlyRate;
				yearlyRate = change.rate;
				r = yearlyRate / 1200;
				// Not a finite number when the payment does not even cover the interest
				const newEnd = k + paymentsNeeded( balance, r, payment );
				const keepPayment = change.mode === "duration" && newEnd <= MAX_LENGTH;
				if ( keepPayment ) end = newEnd;
				else payment = annuity( balance, r, end - k );
				applied[ change.id ] = { raised, forced: change.mode === "duration" && !keepPayment };
			}

			const interest = balance * r;
			const principal = k === end - 1 ? balance : Math.min( payment - interest, balance );
			balance -= principal;

			let early = 0;
			let penalty = 0;
			for ( const change of current.filter( c => c.type === "repay" ) ) {
				if ( balance <= EPSILON ) break;
				const amount = Math.min( change.amount, balance );
				const fee = change.penalty ? amount * r * PENALTY_MONTHS : 0;
				applied[ change.id ] = { amount, penalty: fee };
				early += amount;
				penalty += fee;
				balance -= amount;
				if ( balance <= EPSILON ) break;

				if ( change.mode === "duration" ) end = k + 1 + paymentsNeeded( balance, r, payment );
				else payment = annuity( balance, r, end - k - 1 );
			}

			if ( balance <= EPSILON ) balance = 0;
			rows.push( { at, rate: yearlyRate, payment: interest + principal, interest, principal, early, penalty, balance } );
		}

		let interestLeft = 0;
		for ( const row of rows.toReversed( ) ) {
			row.interestLeft = interestLeft;
			interestLeft += row.interest;
		}

		const sum = key => rows.reduce( ( total, row ) => total + row[ key ], 0 );
		return { rows, applied, interest: sum( "interest" ), penalty: sum( "penalty" ), end: rows.at( -1 ).at };
	}

	globalThis.LoanMath = { annuity, paymentsNeeded, simulate };
} )( );
