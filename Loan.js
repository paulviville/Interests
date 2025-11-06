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
	#monthlyRate = [ ];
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
		console.log( `Loan - constructor ${principalAmount}, ${duration} months, ${rate}%` );
		
		this.#principalAmount = principalAmount;
		this.#initialDuration = duration;
		this.#duration = duration;
		this.#yearlyRate = yearlyRate / 100;
		this.#monthlyRate = this.#yearlyRate / 12;
		this.#startDate = startDate;
	}

	#computeInstallment ( balance, duration, monthlyRate ) {
		const l = balance;
		const r = monthlyRate;
		const d = duration;

		return l * r * Math.pow(1 + r, d) / (Math.pow(1 + r, r) - 1);
	}

	#initializeData ( ) {
		const initialInstallment = this.#computeInstallment( this.#principalAmount, this.#duration, this.#monthlyRate );

		for ( let month = 0; month < duration; ++month ) {
			this.#monthlyRate[ month ] = this.#monthlyRate;
			this.#installments[ month ] = initialInstallment;
			this.#prepayments[ month ] = 0;
		}
	}

	setInstallments ( installment, duration, offset = 0 ) {
		for ( let month = offset; month < duration; ++month ) {

		}
	}
}



// const r = interestRate / 12 / 100;
// const newPrincipal = remainingPrincipal - prepayment;
// const newDuration = Math.ceil(Math.log(monthlyPayment / (monthlyPayment - newPrincipal * r)) / Math.log(1 + r));