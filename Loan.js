// import AttributesContainer from "./AttributesContainer.js";

export default class Loan {
	// #months = new AttributesContainer( );
	// #balance = this.#months.addAttribute( "balance" );
	// #date = this.#months.addAttribute( "date" );
	// #monthlyRate = this.#months.addAttribute( "monthlyRate" );
	// #installments = this.#months.addAttribute( "installments" );
	// #prepayments = this.#months.addAttribute( "prepayments" ); 
	// #disbursments = this.#months.addAttribute( "disbursments" ); 
	// #principalRepayments = this.#months.addAttribute( "principalRepayments" ); 
	// #interestRepayments = this.#months.addAttribute( "interestRepayments" ); 
	
	#balances = [ ];
	#monthlyRates = [ ];
	#installments = [ ];
	#prepayments = [ ];
	#disbursments = [ ]; 
	#principalRepayments = [ ]; 
	#interestRepayments = [ ];

	#startDate;
	#yearlyRate; /// %
	#principalAmount;
	#duration; /// in months
	#initialDuration;

	constructor ( principalAmount, duration, yearlyRate, startDate ) {
		console.log( `Loan - constructor ${principalAmount}, ${duration} months, ${yearlyRate}%` );
		
		this.#principalAmount = principalAmount;
		this.#initialDuration = duration;
		this.#duration = duration;
		this.#yearlyRate = yearlyRate / 100;
		this.#startDate = startDate;

		this.#initializeData( );
	}

	#computeInstallment ( balance, duration, monthlyRate ) {
		const l = balance;
		const d = duration;
		const r = monthlyRate;

		return (l * r * Math.pow(1 + r, d) / (Math.pow(1 + r, d) - 1));
	}

	#recomputeInstallment ( month ) {
		const l = this.#balances[ month ] - this.#prepayments[ month ];
		const d = this.#duration - month;
		const r = this.#monthlyRates[ month ];

		const installment = (l * r * Math.pow(1 + r, d) / (Math.pow(1 + r, d) - 1));
		this.setInstallments( installment, this.#duration, month );
	}

	#initializeData ( ) {
		const monthlyRate = this.#yearlyRate / 12;
		const initialInstallment = this.#computeInstallment( this.#principalAmount, this.#duration, monthlyRate );
		console.log(initialInstallment)
		for ( let month = 0; month < this.#duration; ++month ) {
			this.#monthlyRates[ month ] = monthlyRate;
			this.#installments[ month ] = initialInstallment;
			this.#prepayments[ month ] = 0;
			
			// this.#balances[ month ] = this.#principalAmount - month * initialInstallment;
		}

		this.#interestRepayments[ 0 ] = this.#monthlyRates[ 0 ] * this.#principalAmount;
		this.#principalRepayments[ 0 ] = this.#installments[ 0 ] - this.#interestRepayments[ 0 ];
		this.#balances[ 0 ] = (1 + this.#monthlyRates[ 0 ]) * this.#principalAmount - this.#installments[ 0 ]
		let principal = this.#principalAmount;

		for ( let month = 0; month < this.#duration; ++month ) {
			this.#interestRepayments[ month ] = (this.#monthlyRates[ month ] * principal);
			this.#principalRepayments[ month ] = (this.#installments[ month ] - this.#interestRepayments[ month ]);
			principal = ( principal - this.#principalRepayments[ month ] );
			this.#balances[ month ] = principal;
		}
	}

	// clear ( duration, offset = 0 ) {

	// }

	setInstallments ( installment, duration, offset = 0 ) {
		for ( let month = offset; month < duration; ++month ) {
			this.#installments[ month ] = installment;
		}
	}

	setMonthlyRates ( monthlyRate, duration, offset = 0 ) {
		for ( let month = offset; month < duration; ++month ) {
			this.#monthlyRates[ month ] = monthlyRate;
		}
	}

	computePayments ( duration, offset = 0 ) {
		let principal = this.#balances[ offset ];

		for ( let month = offset; month < duration; ++month ) {
			principal -= this.#prepayments[ month ];
			if ( principal < 0 ) {
				principal = 0; 
			}
			this.#interestRepayments[ month ] = (this.#monthlyRates[ month ] * (principal));
			this.#principalRepayments[ month ] = (this.#installments[ month ] - this.#interestRepayments[ month ]);
			principal = ( principal - this.#principalRepayments[ month ] );

			this.#balances[ month ] = principal;

		}
	}

	earlyRepayment ( month, amount, computeInstallment = false ) {
		this.#prepayments[ month ] = amount;
		if ( computeInstallment ) {
			this.#recomputeInstallment( month );
		}

	}

	log ( detailedMonthly = true, detailedYearly = true ) {
		let totalPrincipal = 0;
		let totalInterests = 0;
		let totalInstallments = 0;

		let yearlyPrincipal = 0;
		let yearlyInterests = 0;
		let yearlyInstallment = 0;

		for ( let m = 0; m < this.#duration; ++m ) {
			if ( detailedMonthly )
				 console.log( `${ m }| balance: ${this.#balances[ m ].toFixed( 2 )} | installment: ${this.#installments[ m ].toFixed( 2 )} | interest: ${this.#interestRepayments[ m ].toFixed( 2 )} | principal: ${this.#principalRepayments[ m ].toFixed( 2 )} | ${this.#prepayments[ m ]}` );
			totalPrincipal += this.#principalRepayments[ m ];
			totalInterests += this.#interestRepayments[ m ];
			totalInstallments += this.#installments[ m ];

			yearlyPrincipal += this.#principalRepayments[ m ];
			yearlyInterests += this.#interestRepayments[ m ];
			yearlyInstallment += this.#installments[ m ];

			if ( detailedYearly && (m+1) % 12 == 0 ) {
				console.log(`yearly: balance ${this.#balances[m].toFixed(2)} | principal ${ yearlyPrincipal.toFixed( 2 ) } | interests ${ yearlyInterests.toFixed( 2 ) } | installments ${ yearlyInstallment.toFixed( 2 ) }`)
				yearlyPrincipal = 0;
				yearlyInterests = 0;
				yearlyInstallment = 0;
			}
		}

		console.log( `total interests: ${ totalInterests.toFixed( 2 ) } | total principal ${ totalPrincipal.toFixed( 2 ) } | total installments ${ totalInstallments.toFixed( 2 ) }` );
	}

	logMonth ( m ) {
		console.log( `${ m }| balance: ${this.#balances[ m ].toFixed( 2 )} | installment: ${this.#installments[ m ].toFixed( 2 )} | interest: ${this.#interestRepayments[ m ].toFixed( 2 )} | principal: ${this.#principalRepayments[ m ].toFixed( 2 )} | ${this.#prepayments[ m ]}` );
	}

	get balances ( ) {
		return this.#balances;
	}

	get installments ( ) {
		return this.#installments;
	}

	get interests ( ) {
		return this.#interestRepayments;
	}
}

// const r = interestRate / 12 / 100;
// const newPrincipal = remainingPrincipal - prepayment;
// const newDuration = Math.ceil(Math.log(monthlyPayment / (monthlyPayment - newPrincipal * r)) / Math.log(1 + r));