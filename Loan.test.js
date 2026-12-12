// Run with: node --test
const test = require( "node:test" );
const assert = require( "node:assert/strict" );
require( "./Loan.js" );
const { annuity, simulate } = globalThis.LoanMath;

const near = ( a, b, tolerance = 0.005 ) => assert.ok( Math.abs( a - b ) <= tolerance, `${ a } != ${ b }` );
const base = { amount: 146000, months: 300, rate: 3.55, start: 24300, changes: [ ] };
const run = ( ...changes ) => simulate( { ...base, changes: changes.map( ( c, id ) => ( { id, ...c, at: base.start + c.k } ) ) } );
const repay = ( k, amount, mode, penalty = false ) => ( { type: "repay", k, amount, mode, penalty } );

/** Holds for any schedule: interest follows the balance, and every euro borrowed is repaid */
function checkLedger ( { rows }, amount = base.amount ) {
	let balance = amount;
	for ( const row of rows ) {
		near( row.interest, balance * row.rate / 1200, 1e-6 );
		near( row.payment, row.interest + row.principal, 1e-6 );
		balance -= row.principal + row.early;
		near( row.balance, balance, 1e-5 );
		assert.ok( row.balance >= 0 && row.principal > 0 );
	}
	assert.equal( rows.at( -1 ).balance, 0 );
}

test( "published reference payments", ( ) => {
	near( annuity( 100000, 0.06 / 12, 360 ), 599.55 );
	near( annuity( 200000, 0.04 / 12, 360 ), 954.83 );
} );

test( "plain loan matches the closed-form balance", ( ) => {
	const s = run( );
	checkLedger( s );
	assert.equal( s.rows.length, 300 );
	const r = base.rate / 1200, g = ( 1 + r ) ** 100;
	near( s.rows[ 99 ].balance, base.amount * g - s.rows[ 0 ].payment * ( g - 1 ) / r );
	near( s.interest, 300 * s.rows[ 0 ].payment - base.amount );
} );

test( "zero rate", ( ) => {
	const s = simulate( { amount: 12000, months: 12, rate: 0, start: 0, changes: [ { id: 1, type: "repay", at: 2, amount: 2500, penalty: true, mode: "duration" } ] } );
	checkLedger( s, 12000 );
	assert.equal( s.rows.length, 10 );
	near( s.rows.at( -1 ).payment, 500 );
	assert.equal( s.penalty, 0 );
} );

test( "repayment lowering the payment keeps the end date", ( ) => {
	const plain = run( ), s = run( repay( 26, 15000, "payment" ) );
	checkLedger( s );
	assert.equal( s.rows.length, 300 );
	near( s.rows[ 26 ].payment, plain.rows[ 26 ].payment );
	near( s.rows[ 27 ].payment, annuity( plain.rows[ 26 ].balance - 15000, base.rate / 1200, 273 ) );
	near( s.rows[ 299 ].payment, s.rows[ 27 ].payment );
} );

test( "repayment shortening the loan keeps the payment", ( ) => {
	const s = run( repay( 26, 15000, "duration" ) );
	checkLedger( s );
	assert.ok( s.rows.length < 300 );
	near( s.rows.at( -2 ).payment, s.rows[ 0 ].payment );
	assert.ok( s.rows.at( -1 ).payment <= s.rows[ 0 ].payment + 0.005 );
	assert.ok( s.interest < run( repay( 26, 15000, "payment" ) ).interest );
} );

test( "penalty is 6 months of interest at the current rate and does not alter the schedule", ( ) => {
	near( run( repay( 26, 15000, "payment", true ) ).penalty, 15000 * 0.0355 / 2 );
	near( run( { type: "rate", k: 10, rate: 2 }, repay( 26, 15000, "payment", true ) ).penalty, 150 );
	near( run( repay( 26, 15000, "payment", true ) ).interest, run( repay( 26, 15000, "payment" ) ).interest );
} );

test( "rate change recomputes the payment from that month", ( ) => {
	const plain = run( ), s = run( { type: "rate", k: 100, rate: 5 } );
	checkLedger( s );
	assert.equal( s.rows.length, 300 );
	near( s.rows[ 99 ].payment, plain.rows[ 99 ].payment );
	near( s.rows[ 100 ].payment, annuity( plain.rows[ 99 ].balance, 0.05 / 12, 200 ) );
} );

test( "rate change keeping the payment moves the end date", ( ) => {
	const plain = run( );
	const lower = run( { type: "rate", k: 100, rate: 2, mode: "duration" } );
	checkLedger( lower );
	near( lower.rows[ 100 ].payment, plain.rows[ 0 ].payment );
	near( lower.rows.at( -2 ).payment, plain.rows[ 0 ].payment );
	assert.ok( lower.rows.length < 300 );
	assert.deepEqual( lower.applied[ 0 ], { raised: false, forced: false } );
	assert.ok( lower.interest < run( { type: "rate", k: 100, rate: 2, mode: "payment" } ).interest );

	const higher = run( { type: "rate", k: 100, rate: 5, mode: "duration" } );
	checkLedger( higher );
	near( higher.rows[ 300 ].payment, plain.rows[ 0 ].payment );
	assert.ok( higher.rows.length > 300 );
	assert.deepEqual( higher.applied[ 0 ], { raised: true, forced: false } );

	assert.equal( run( { type: "rate", k: 100, rate: 3.55, mode: "duration" } ).rows.length, 300 );
} );

test( "payment is recomputed when it cannot repay the loan at the new rate", ( ) => {
	const s = run( { type: "rate", k: 10, rate: 9, mode: "duration" } );
	checkLedger( s );
	assert.equal( s.rows.length, 300 );
	assert.deepEqual( s.applied[ 0 ], { raised: true, forced: true } );
	near( s.interest, run( { type: "rate", k: 10, rate: 9, mode: "payment" } ).interest );
} );

test( "interest left is the interest of all later payments", ( ) => {
	const s = run( repay( 26, 15000, "payment" ), { type: "rate", k: 100, rate: 2, mode: "duration" } );
	near( s.rows[ 0 ].interestLeft, s.interest - s.rows[ 0 ].interest );
	near( s.rows[ 50 ].interestLeft, s.rows.slice( 51 ).reduce( ( sum, row ) => sum + row.interest, 0 ) );
	assert.equal( s.rows.at( -1 ).interestLeft, 0 );
} );

test( "repayment is capped at the balance, and later changes are not applied", ( ) => {
	const s = run( repay( 50, 1e9, "payment", true ), repay( 60, 1000, "payment" ) );
	checkLedger( s );
	assert.equal( s.rows.length, 51 );
	near( s.applied[ 0 ].amount, run( ).rows[ 50 ].balance );
	assert.equal( s.applied[ 1 ], undefined );
} );

test( "random combinations of changes stay consistent", ( ) => {
	let seed = 7;
	const random = ( ) => ( seed = seed * 16807 % 2147483647 ) / 2147483647;
	for ( let i = 0; i < 2000; ++i ) {
		checkLedger( run( ...Array.from( { length: 5 }, ( ) => random( ) < 0.3
			? { type: "rate", k: Math.floor( random( ) * 300 ), rate: random( ) < 0.2 ? 0 : random( ) * 12, mode: random( ) < 0.5 ? "payment" : "duration" }
			: repay( Math.floor( random( ) * 300 ), random( ) * 40000, random( ) < 0.5 ? "payment" : "duration", random( ) < 0.5 ) ) ) );
	}
} );
