/**
 * Simulation files: loans and their changes as JSON, with dates written "YYYY-MM".
 * No DOM access, so it can be tested with Node.
 */
( function ( ) {
	const FORMAT = "loan-simulation";
	const VERSION = 1;
	const MAX_LOANS = 8; // one distinct colour each
	const MAX_MONTHS = 600;

	const writeMonth = at => `${ Math.floor( at / 12 ) }-${ String( at % 12 + 1 ).padStart( 2, "0" ) }`;

	function stringify ( loans ) {
		return JSON.stringify( {
			format: FORMAT,
			version: VERSION,
			loans: loans.map( loan => ( {
				name: loan.name,
				amount: loan.amount,
				months: loan.months,
				rate: loan.rate,
				start: writeMonth( loan.start ),
				hidden: loan.hidden,
				changes: loan.changes.map( ( { id, at, type, ...values } ) => ( { type, date: writeMonth( at ), ...values } ) ),
			} ) ),
		}, null, "\t" );
	}

	/**
	 * Read a simulation file. Throws an Error with a readable message if anything is invalid,
	 * so a bad file never replaces part of the current simulation.
	 * @returns {{ loans: Object[], nextId: number }}
	 */
	function parse ( text ) {
		let data;
		try { data = JSON.parse( text ); } catch { throw new Error( "This file is not valid JSON." ); }
		if ( data?.format !== FORMAT || !Array.isArray( data.loans ) ) throw new Error( "This file is not a loan simulation." );
		if ( data.version !== VERSION ) throw new Error( "This file was saved by a different version of the simulator." );
		if ( !data.loans.length ) throw new Error( "This file contains no loans." );
		if ( data.loans.length > MAX_LOANS ) throw new Error( `This file has more than ${ MAX_LOANS } loans.` );

		let nextId = 1;
		const loans = data.loans.map( ( loan, slot ) => {
			const where = `Loan ${ slot + 1 }`;
			const name = typeof loan?.name === "string" ? loan.name.trim( ).slice( 0, 40 ) : "";
			const months = number( loan?.months, 1, MAX_MONTHS, `${ where }: months` );
			if ( !Number.isInteger( months ) ) throw new Error( `${ where }: months must be a whole number.` );
			if ( !Array.isArray( loan.changes ?? [ ] ) ) throw new Error( `${ where }: changes must be a list.` );
			return {
				id: nextId++,
				slot,
				name: name || where,
				amount: number( loan.amount, 1, 1e9, `${ where }: amount` ),
				months,
				rate: number( loan.rate, 0, 100, `${ where }: rate` ),
				start: month( loan.start, 2150, `${ where }: start` ),
				hidden: loan.hidden === true,
				changes: ( loan.changes ?? [ ] )
					.map( ( change, i ) => readChange( change, nextId++, `${ where }, change ${ i + 1 }` ) )
					.sort( ( a, b ) => a.at - b.at ),
			};
		} );
		return { loans, nextId };
	}

	function readChange ( change, id, where ) {
		const common = { id, type: change?.type, at: month( change?.date, 2250, `${ where }: date` ) };
		if ( ![ "repay", "rate" ].includes( change.type ) ) throw new Error( `${ where }: type must be "repay" or "rate".` );
		// Rate changes had no mode in older files: they always recomputed the payment
		const mode = change.mode ?? ( change.type === "rate" ? "payment" : undefined );
		if ( ![ "payment", "duration" ].includes( mode ) ) throw new Error( `${ where }: mode must be "payment" or "duration".` );
		if ( change.type === "rate" ) return { ...common, rate: number( change.rate, 0, 100, `${ where }: rate` ), mode };
		if ( typeof change.penalty !== "boolean" ) throw new Error( `${ where }: penalty must be true or false.` );
		return { ...common, amount: number( change.amount, 0.01, Infinity, `${ where }: amount` ), penalty: change.penalty, mode };
	}

	function number ( value, min, max, label ) {
		if ( Number.isFinite( value ) && value >= min && value <= max ) return value;
		throw new Error( `${ label } must be a number ${ max === Infinity ? `of at least ${ min }` : `from ${ min } to ${ max }` }.` );
	}

	function month ( value, maxYear, label ) {
		const [ , year, m ] = /^(\d{4})-(0[1-9]|1[0-2])$/.exec( value ) ?? [ ];
		if ( year >= 1950 && year <= maxYear ) return year * 12 + Number( m ) - 1;
		throw new Error( `${ label } must be a month like "2030-09", from 1950 to ${ maxYear }.` );
	}

	globalThis.Simulation = { MAX_LOANS, MAX_MONTHS, stringify, parse };
} )( );
