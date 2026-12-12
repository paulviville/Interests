// Run with: node --test
const test = require( "node:test" );
const assert = require( "node:assert/strict" );
require( "./Simulation.js" );
const { stringify, parse } = globalThis.Simulation;

const loans = [
	{ id: 1, slot: 0, name: "House", amount: 146000, months: 300, rate: 3.55, start: 2026 * 12 + 11, hidden: false, changes: [
		{ id: 2, type: "repay", at: 2034 * 12, amount: 15000.5, penalty: true, mode: "duration" },
		{ id: 3, type: "rate", at: 2040 * 12 + 11, rate: 0, mode: "duration" },
	] },
	{ id: 4, slot: 1, name: "Car é €", amount: 22000, months: 61, rate: 4.9, start: 2028 * 12 + 2, hidden: true, changes: [ ] },
];

test( "a saved simulation loads back identically", ( ) => {
	assert.deepEqual( parse( stringify( loans ) ), { loans, nextId: 5 } );
	assert.match( stringify( loans ), /"start": "2026-12"/ );
} );

test( "older files, without a mode on rate changes, still load", ( ) => {
	const data = JSON.parse( stringify( loans ) );
	delete data.loans[ 0 ].changes[ 1 ].mode;
	assert.equal( parse( JSON.stringify( data ) ).loans[ 0 ].changes[ 1 ].mode, "payment" );
} );

test( "invalid files are refused with a message", ( ) => {
	const edited = edit => {
		const data = JSON.parse( stringify( loans ) );
		edit( data );
		return JSON.stringify( data );
	};
	for ( const [ text, message ] of [
		[ "{", /not valid JSON/ ],
		[ "null", /not a loan simulation/ ],
		[ "[]", /not a loan simulation/ ],
		[ edited( d => d.version = 2 ), /different version/ ],
		[ edited( d => d.loans = [ ] ), /no loans/ ],
		[ edited( d => d.loans = Array( 9 ).fill( d.loans[ 0 ] ) ), /more than 8/ ],
		[ edited( d => d.loans[ 0 ] = null ), /Loan 1: months/ ],
		[ edited( d => d.loans[ 1 ].amount = "22000" ), /Loan 2: amount/ ],
		[ edited( d => d.loans[ 0 ].months = 1.5 ), /whole number/ ],
		[ edited( d => d.loans[ 0 ].start = "2026-13" ), /Loan 1: start/ ],
		[ edited( d => d.loans[ 0 ].changes = { } ), /must be a list/ ],
		[ edited( d => d.loans[ 0 ].changes[ 0 ] = null ), /change 1: date/ ],
		[ edited( d => d.loans[ 0 ].changes[ 0 ].type = "x" ), /change 1: type/ ],
		[ edited( d => d.loans[ 0 ].changes[ 0 ].mode = "x" ), /change 1: mode/ ],
		[ edited( d => d.loans[ 0 ].changes[ 1 ].rate = -1 ), /change 2: rate/ ],
	] ) assert.throws( ( ) => parse( text ), { message } );
} );
