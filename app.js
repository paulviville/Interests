( function ( ) {
	const { simulate } = LoanMath;
	const STORAGE_KEY = "loan-simulator";
	const { MAX_LOANS, MAX_MONTHS } = Simulation;

	const $ = selector => document.querySelector( selector );
	const loanForm = $( "#loan-form" ), changeForm = $( "#change-form" );
	const loanFields = loanForm.elements, changeFields = changeForm.elements;
	const loanSubmit = loanForm.querySelector( ".primary" ), changeSubmit = changeForm.querySelector( ".primary" );

	const euros = new Intl.NumberFormat( "en-IE", { style: "currency", currency: "EUR" } );
	const wholeEuros = new Intl.NumberFormat( "en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 } );
	const money = value => euros.format( value );
	const rounded = value => wholeEuros.format( value );
	const dateText = at => `${ MONTH_NAMES[ at % 12 ] } ${ Math.floor( at / 12 ) }`;
	const today = new Date( );
	const thisMonth = today.getFullYear( ) * 12 + today.getMonth( );

	/** Create an element; strings are always inserted as text */
	function el ( tag, properties = { }, ...children ) {
		const node = Object.assign( document.createElement( tag ), properties );
		node.append( ...children );
		return node;
	}

	const color = loan => `var(--series-${ loan.slot })`;
	function swatch ( loan, className = "swatch" ) {
		const node = el( "span", { className } );
		node.style.background = color( loan );
		return node;
	}

	// ---- State

	let state = { loans: [ ], nextId: 1, selectedId: null, selectedAt: null, columns: false, stacked: true, zoom: 0, pan: 0 };
	let editingLoan = null, editingChange = null, loanFormOpen = false;
	let results = new Map( ); // loan id -> { actual: schedule, original: schedule without changes }

	try {
		const saved = JSON.parse( localStorage.getItem( STORAGE_KEY ) );
		if ( Array.isArray( saved?.loans ) ) state = { ...state, ...saved };
	} catch { /* unreadable or blocked storage: start empty */ }

	const findLoan = id => state.loans.find( loan => loan.id === id );
	const selectedLoan = ( ) => findLoan( state.selectedId );
	const visibleLoans = ( ) => state.loans.filter( loan => !loan.hidden );
	const actual = loan => results.get( loan.id ).actual;
	const rowAt = ( loan, at ) => actual( loan ).rows[ at - loan.start ];

	function update ( ) {
		results = new Map( state.loans.map( loan => [ loan.id, {
			actual: simulate( loan ),
			original: simulate( { ...loan, changes: [ ] } ),
		} ] ) );
		$( "#save-file" ).disabled = $( "#export-pdf" ).disabled = !state.loans.length;
		renderLoans( );
		renderChanges( );
		renderResults( );
		try { localStorage.setItem( STORAGE_KEY, JSON.stringify( state ) ); } catch { /* not saved, still usable */ }
	}

	// ---- Simulation files

	const day = [ today.getFullYear( ), today.getMonth( ) + 1, today.getDate( ) ].map( n => String( n ).padStart( 2, "0" ) ).join( "-" );

	$( "#save-file" ).addEventListener( "click", ( ) => {
		const url = URL.createObjectURL( new Blob( [ Simulation.stringify( state.loans ) ], { type: "application/json" } ) );
		el( "a", { href: url, download: `loan-simulation-${ day }.json` } ).click( );
		setTimeout( ( ) => URL.revokeObjectURL( url ), 10000 );
	} );

	$( "#load-file" ).addEventListener( "click", ( ) => $( "#file-input" ).click( ) );
	$( "#file-input" ).addEventListener( "change", async event => {
		const [ file ] = event.target.files;
		if ( !file ) return;
		const error = $( "#file-error" );
		error.textContent = "";
		try {
			const loaded = Simulation.parse( await file.text( ) );
			if ( state.loans.length && !confirm( `Replace the current loans with "${ file.name }"?` ) ) return;
			state = { ...state, ...loaded, zoom: 0, pan: 0 };
			editingChange = null;
			closeLoanForm( );
			selectLoan( state.loans[ 0 ].id );
		} catch ( problem ) {
			error.textContent = `Could not load ${ file.name }. ${ problem.message }`;
		} finally {
			event.target.value = ""; // so the same file can be chosen again
		}
	} );

	// ---- Loan form

	for ( const fields of [ loanFields, changeFields ] ) {
		fields.month.append( ...MONTH_NAMES.map( ( name, i ) => new Option( name, i ) ) );
	}
	const readDate = fields => fields.year.valueAsNumber * 12 + Number( fields.month.value );
	function writeDate ( fields, at ) {
		fields.month.value = at % 12;
		fields.year.value = Math.floor( at / 12 );
	}

	function openLoanForm ( loan = null ) {
		editingLoan = loan?.id ?? null;
		loanFormOpen = true;
		loanFields.name.value = loan?.name ?? "";
		if ( loan ) {
			const unit = loan.months % 12 === 0 ? 12 : 1;
			loanFields.amount.value = loan.amount;
			loanFields.unit.value = unit;
			loanFields.duration.value = loan.months / unit;
			loanFields.rate.value = loan.rate;
			writeDate( loanFields, loan.start );
		}
		checkDuration( );
		renderLoans( );
		loanFields.name.focus( );
	}

	function closeLoanForm ( ) {
		editingLoan = null;
		loanFormOpen = false;
	}

	function checkDuration ( ) {
		const tooLong = loanFields.duration.value * loanFields.unit.value > MAX_MONTHS;
		loanFields.duration.setCustomValidity( tooLong ? `The maximum is ${ MAX_MONTHS / 12 } years.` : "" );
	}
	loanForm.addEventListener( "input", checkDuration );

	loanForm.addEventListener( "submit", event => {
		event.preventDefault( );
		let loan = findLoan( editingLoan );
		if ( !loan ) {
			const used = state.loans.map( l => l.slot );
			const slot = [ ...Array( MAX_LOANS ).keys( ) ].find( i => !used.includes( i ) );
			loan = { id: state.nextId++, slot, changes: [ ], hidden: false };
			state.loans.push( loan );
		}
		Object.assign( loan, {
			name: loanFields.name.value.trim( ) || `Loan ${ loan.slot + 1 }`,
			amount: loanFields.amount.valueAsNumber,
			months: loanFields.duration.value * loanFields.unit.value,
			rate: loanFields.rate.valueAsNumber,
			start: readDate( loanFields ),
		} );
		closeLoanForm( );
		selectLoan( loan.id );
	} );
	$( "#show-loan-form" ).addEventListener( "click", ( ) => openLoanForm( ) );
	$( "#cancel-loan" ).addEventListener( "click", ( ) => { closeLoanForm( ); renderLoans( ); } );

	// ---- Change form

	/** Select a loan, and optionally a month, as the target of the next change */
	function selectLoan ( id, at = null ) {
		if ( id !== state.selectedId ) editingChange = null;
		const loan = findLoan( id );
		state.selectedId = loan?.id ?? null;
		state.selectedAt = null;
		if ( loan ) {
			const wanted = at ?? ( changeFields.year.value ? readDate( changeFields ) : thisMonth );
			state.selectedAt = Math.min( simulate( loan ).end, Math.max( loan.start, wanted ) );
			writeDate( changeFields, state.selectedAt );
		}
		update( );
	}

	function readChange ( ) {
		const type = changeFields.type.value;
		const common = { id: editingChange ?? "draft", type, at: readDate( changeFields ) };
		const mode = changeFields.mode.value;
		return type === "rate"
			? { ...common, rate: changeFields.rate.valueAsNumber, mode }
			: { ...common, amount: changeFields.amount.valueAsNumber, penalty: changeFields.penalty.checked, mode };
	}

	const withoutChange = ( loan, id ) => loan.changes.filter( c => c.id !== id );
	const withChange = ( loan, change ) => [ ...withoutChange( loan, change.id ), change ].sort( ( a, b ) => a.at - b.at );

	function editChange ( loan, change ) {
		editingChange = change.id;
		state.selectedId = loan.id;
		state.selectedAt = change.at;
		writeDate( changeFields, change.at );
		changeFields.type.value = change.type;
		if ( change.type === "rate" ) changeFields.rate.value = change.rate;
		else {
			changeFields.amount.value = change.amount;
			changeFields.penalty.checked = change.penalty;
		}
		changeFields.mode.value = change.mode ?? "payment"; // absent from rate changes saved by older versions
		update( );
		changeForm.scrollIntoView( { block: "nearest" } );
	}

	changeForm.addEventListener( "input", event => {
		if ( event.target === changeFields.loan ) return selectLoan( Number( changeFields.loan.value ) );
		if ( [ changeFields.month, changeFields.year ].includes( event.target ) && changeFields.year.validity.valid ) {
			state.selectedAt = readDate( changeFields );
			renderCharts( );
		}
		renderPreview( );
	} );
	changeForm.addEventListener( "submit", event => {
		event.preventDefault( );
		const loan = selectedLoan( );
		const change = readChange( );
		if ( editingChange === null ) change.id = state.nextId++;
		loan.changes = withChange( loan, change );
		editingChange = null;
		update( );
	} );
	$( "#cancel-change" ).addEventListener( "click", ( ) => { editingChange = null; update( ); } );

	// ---- Side panel

	const ICONS = {
		Edit: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5l.7-3.2 7.6-7.6a1.4 1.4 0 0 1 2 0l.5.5a1.4 1.4 0 0 1 0 2l-7.6 7.6zM9.5 4l2.5 2.5"/></svg>',
		Remove: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4.5h11M6 4.5v-2h4v2M4 4.5l.6 9h6.8l.6-9M6.7 7v4M9.3 7v4"/></svg>',
	};
	const iconButton = ( action, target, onclick ) => el( "button", {
		type: "button", className: "icon", innerHTML: ICONS[ action ], title: action, ariaLabel: `${ action } ${ target }`, onclick,
	} );
	const actions = ( target, edit, remove ) => el( "div", { className: "actions" },
		iconButton( "Edit", target, edit ), iconButton( "Remove", target, remove ) );

	function renderLoans ( ) {
		$( "#loan-list" ).replaceChildren( ...state.loans.map( loan => {
			const { rows, end } = actual( loan );
			const selected = loan.id === state.selectedId;
			const select = el( "button", { type: "button", className: "select", ariaPressed: selected, onclick: ( ) => selectLoan( loan.id ) },
				el( "div", { className: "title" }, swatch( loan ), el( "strong", { }, loan.name ) ),
				el( "div", { className: "detail" }, `${ money( loan.amount ) } at ${ loan.rate }%` ),
				el( "div", { className: "detail" }, `${ money( rows[ 0 ].payment ) } a month at first` ),
				el( "div", { className: "detail" }, `${ dateText( loan.start ) } to ${ dateText( end ) }` ) );
			const item = el( "div", { className: selected ? "item selected" : "item" },
				el( "div", { className: "entry" }, select, actions( loan.name, ( ) => openLoanForm( loan ), ( ) => removeLoan( loan ) ) ) );
			if ( loan.changes.length ) item.append( el( "ul", { className: "changes" }, ...loan.changes.map( change => changeItem( loan, change ) ) ) );
			return item;
		} ) );

		const open = loanFormOpen || !state.loans.length;
		loanForm.hidden = !open;
		$( "#cancel-loan" ).hidden = !state.loans.length;
		$( "#loan-form-title" ).textContent = editingLoan === null ? "Add a loan" : "Edit loan";
		loanSubmit.textContent = editingLoan === null ? "Add loan" : "Save loan";
		const add = $( "#show-loan-form" );
		add.hidden = open;
		add.disabled = state.loans.length >= MAX_LOANS;
		add.textContent = add.disabled ? `Maximum of ${ MAX_LOANS } loans reached` : "Add a loan";
	}

	function removeLoan ( loan ) {
		if ( loan.changes.length && !confirm( `Remove "${ loan.name }" and its changes?` ) ) return;
		state.loans = state.loans.filter( l => l !== loan );
		if ( editingLoan === loan.id ) closeLoanForm( );
		if ( state.selectedId === loan.id ) selectLoan( state.loans[ 0 ]?.id ?? null );
		else update( );
	}

	/** What a change does: { action, details: [ ], applied } */
	function describeChange ( loan, change ) {
		const effect = actual( loan ).applied[ change.id ];
		const details = [ ];
		if ( !effect ) details.push( "Not applied: nothing is owed on this loan at that date" );
		else if ( change.type === "repay" ) {
			if ( effect.amount < change.amount ) details.push( `Limited to the ${ money( effect.amount ) } still owed` );
			details.push( change.penalty ? `Penalty: ${ money( effect.penalty ) }` : "No penalty" );
		}
		else if ( effect.forced ) details.push( "The previous payment was too low to repay the loan at this rate, so it was raised" );
		const result = change.mode === "duration" && !effect?.forced
			? effect?.raised ? "longer loan" : "shorter loan"
			: effect?.raised ? "higher payment" : "lower payment";
		const action = `${ change.type === "rate" ? `New rate: ${ change.rate }%` : `Repay ${ money( change.amount ) }` }${ effect ? `, ${ result }` : "" }`;
		return { action, details, applied: Boolean( effect ) };
	}

	function changeItem ( loan, change ) {
		const { action, details, applied } = describeChange( loan, change );
		return el( "li", { className: change.id === editingChange ? "entry editing" : "entry" },
			el( "div", { className: "title" }, el( "strong", { }, dateText( change.at ) ) ),
			el( "div", { }, action ),
			...details.map( text => el( "div", { className: applied ? "detail" : "warning" }, text ) ),
			actions( `${ loan.name }, ${ dateText( change.at ) }`, ( ) => editChange( loan, change ), ( ) => {
				loan.changes = withoutChange( loan, change.id );
				if ( editingChange === change.id ) editingChange = null;
				update( );
			} ) );
	}

	function renderChanges ( ) {
		const loan = selectedLoan( );
		$( "#change-section" ).hidden = !loan;
		if ( !loan ) return;

		changeFields.loan.replaceChildren( ...state.loans.map( l => new Option( l.name, l.id ) ) );
		changeFields.loan.value = loan.id;
		changeSubmit.textContent = editingChange === null ? "Apply change" : "Save change";
		$( "#cancel-change" ).hidden = editingChange === null;
		renderPreview( );
	}

	/** Effect of the change being typed, compared with the loan without it */
	function renderPreview ( ) {
		const isRate = changeFields.type.value === "rate";
		// Disabled fieldsets are skipped by form validation
		$( "#rate-fields" ).hidden = $( "#rate-fields" ).disabled = !isRate;
		$( "#repay-fields" ).hidden = $( "#repay-fields" ).disabled = isRate;

		const loan = selectedLoan( ), preview = $( "#preview" );
		const change = readChange( );
		const before = simulate( { ...loan, changes: withoutChange( loan, change.id ) } );
		const raised = isRate && change.rate > ( before.rows[ change.at - loan.start ]?.rate ?? loan.rate );
		$( "#mode-payment" ).textContent = raised ? "Raise the monthly payment" : "Lower the monthly payment";
		$( "#mode-duration" ).textContent = raised ? "Lengthen the loan" : "Shorten the loan";

		preview.replaceChildren( );
		preview.hidden = !changeForm.matches( ":valid" );
		changeSubmit.disabled = false;
		if ( preview.hidden ) return;

		const after = simulate( { ...loan, changes: withChange( loan, change ) } );
		const effect = after.applied[ change.id ];
		if ( !effect ) {
			changeSubmit.disabled = true;
			preview.append( el( "span", { className: "warning" }, change.at < loan.start
				? `This loan starts in ${ dateText( loan.start ) }.`
				: `Nothing is left to repay: this loan ends in ${ dateText( before.end ) }.` ) );
			return;
		}

		if ( effect.forced ) {
			changeSubmit.disabled = true;
			preview.append( el( "span", { className: "warning" }, "The current payment is too low to repay the loan at this rate. Raise the monthly payment instead." ) );
			return;
		}

		const line = ( label, text ) => preview.append( el( "div", { }, el( "span", { }, label ), el( "span", { }, text ) ) );
		const from = isRate ? change.at : change.at + 1;
		const oldRow = before.rows[ from - loan.start ], newRow = after.rows[ from - loan.start ];
		if ( newRow ) line( `Payment, ${ dateText( from ) }`, `${ money( oldRow.payment ) } → ${ money( newRow.payment ) }` );
		else line( "Loan", "Fully repaid" );
		line( "Last payment", before.end === after.end ? `${ dateText( after.end ) } (same)` : `${ dateText( before.end ) } → ${ dateText( after.end ) }` );
		if ( effect.amount < change.amount ) line( "Limited to balance", money( effect.amount ) );
		if ( effect.penalty ) line( "Penalty, on top", money( effect.penalty ) );
		const saved = before.interest + before.penalty - after.interest - after.penalty;
		line( saved >= 0 ? "Net saving" : "Extra cost", money( Math.abs( saved ) ) );
	}

	// ---- Results

	const charts = [
		{ selector: "#balance-chart", label: "Remaining principal", key: "balance", step: false },
		{ selector: "#payment-chart", label: "Monthly payments", key: "payment", step: true },
	].map( ( { selector, label, key, step } ) => ( {
		key,
		chart: createChart( $( selector ), {
			label, step,
			tooltip: at => tooltipContent( at, key ),
			onHover: at => charts.forEach( c => c.chart.hover( at ) ),
			onSelect: ( at, id ) => {
				// From the keyboard no loan is pointed at: keep the selected one if it runs that month
				const running = visibleLoans( ).filter( loan => rowAt( loan, at ) );
				const target = id ?? ( running.find( loan => loan.id === state.selectedId ) ?? running[ 0 ] )?.id;
				if ( target === undefined ) return;
				editingChange = null;
				selectLoan( target, at );
				// Bring the form into view; no effect on narrow screens, where the panel does not scroll
				$( "aside" ).scrollTop = $( "#change-section" ).offsetTop - 16;
			},
			onRange: ( range, done ) => {
				state.range = range;
				if ( done ) return update( );
				// Live while dragging: only the shading and the totals
				charts.forEach( c => c.chart.setRange( range ) );
				renderPeriod( );
			},
		} ),
	} ) );

	/** Split of one or several payments between interest and principal */
	function shares ( rows ) {
		const sum = key => rows.reduce( ( total, row ) => total + row[ key ], 0 );
		const interest = sum( "interest" ), principal = sum( "principal" );
		const percent = Math.round( 100 * interest / ( interest + principal ) );
		return `${ money( interest ) } interest (${ percent }%), ${ money( principal ) } principal (${ 100 - percent }%)`;
	}

	function stillToPay ( rows ) {
		const interest = rows.reduce( ( total, row ) => total + row.interestLeft, 0 );
		const balance = rows.reduce( ( total, row ) => total + row.balance, 0 );
		return `+ ${ money( interest ) } interest left = ${ money( balance + interest ) }`;
	}

	function tooltipContent ( at, key ) {
		const content = el( "div", { }, dateText( at ) );
		const entry = ( mark, value, name ) => content.append(
			el( "div", { className: "entry" }, mark, el( "strong", { }, money( value ) ), el( "span", { }, name ) ) );
		const note = text => content.append( el( "div", { className: "note" }, text ) );

		const loans = visibleLoans( ).filter( loan => rowAt( loan, at ) );
		if ( !loans.length ) note( "No payment" );
		// Same order as the stack, top first
		for ( const loan of [ ...loans ].reverse( ) ) {
			const row = rowAt( loan, at );
			entry( swatch( loan, "key" ), row[ key ], loan.name );
			note( key === "payment" ? shares( [ row ] ) : stillToPay( [ row ] ) );
			if ( row.early ) note( `Early repayment: ${ money( row.early ) }${ row.penalty ? ` + ${ money( row.penalty ) } penalty` : "" }` );
			if ( loan.changes.some( c => c.type === "rate" && c.at === at ) ) note( `New rate: ${ row.rate }%` );
		}
		if ( loans.length > 1 ) {
			const rows = loans.map( loan => rowAt( loan, at ) );
			entry( el( "span", { className: "key" } ), rows.reduce( ( sum, row ) => sum + row[ key ], 0 ), "Total" );
			note( key === "payment" ? shares( rows ) : stillToPay( rows ) );
		}
		return content;
	}

	function renderResults ( ) {
		$( "#empty" ).hidden = state.loans.length > 0;
		$( "#results" ).hidden = !state.loans.length;
		if ( !state.loans.length ) return;

		$( "#legend" ).replaceChildren( ...state.loans.map( ( loan, i ) => el( "label", { },
			el( "input", { type: "checkbox", checked: !loan.hidden, onchange: event => {
				loan.hidden = !event.target.checked;
				update( );
				$( "#legend" ).querySelectorAll( "input" )[ i ].focus( );
			} } ),
			swatch( loan ), loan.name ) ) );
		const shown = visibleLoans( );
		$( "#tiles" ).replaceChildren( ...( shown.length ? tiles( shown ) : [ "Tick a loan to display it." ] ) );
		renderCharts( );
		renderPeriod( );
		renderSchedule( );
	}

	/** Key figures of one or several loans */
	function tiles ( loans ) {
		const sum = f => loans.reduce( ( total, loan ) => total + f( loan ), 0 );
		const first = Math.min( ...loans.map( loan => loan.start ) );
		const last = Math.max( ...loans.map( loan => actual( loan ).end ) );
		let peak = { payment: 0 };
		for ( let at = first; at <= last; ++at ) {
			const payment = sum( loan => rowAt( loan, at )?.payment ?? 0 );
			if ( payment > peak.payment + 0.005 ) peak = { at, payment };
		}
		const interest = sum( loan => actual( loan ).interest );
		const penalties = sum( loan => actual( loan ).penalty );
		const saved = sum( loan => results.get( loan.id ).original.interest ) - interest - penalties;

		const tile = ( label, value, note = "" ) => el( "div", { },
			el( "div", { className: "label" }, label ), el( "div", { className: "value" }, value ), el( "div", { className: "note" }, note ) );
		return [
			tile( "Borrowed", rounded( sum( loan => loan.amount ) ) ),
			tile( "Highest monthly payment", money( peak.payment ), `from ${ dateText( peak.at ) }` ),
			tile( "Total interest", rounded( interest ), penalties ? `plus ${ rounded( penalties ) } in penalties` : "" ),
			tile( saved < -0.5 ? "Extra cost of changes" : "Saved by changes", rounded( Math.abs( saved ) ), penalties ? "after penalties" : "" ),
			tile( "Last payment", dateText( last ) ),
		];
	}

	const chartSeries = ( loans, key ) => loans.map( loan => ( {
		id: loan.id, name: loan.name, color: color( loan ), start: loan.start,
		values: actual( loan ).rows.map( row => row[ key ] ),
		lower: key === "payment" ? actual( loan ).rows.map( row => row.principal ) : null,
		extra: key === "balance" ? actual( loan ).rows.map( row => row.interestLeft ) : null,
		marks: loan.changes.filter( c => actual( loan ).applied[ c.id ] ).map( c => c.at ),
	} ) );

	/** First month and number of months covered by the loans */
	function period ( loans ) {
		const first = Math.min( ...loans.map( loan => loan.start ) );
		return { first, span: Math.max( ...loans.map( loan => actual( loan ).end ) ) - first + 1 };
	}

	function renderCharts ( ) {
		const loans = visibleLoans( );
		for ( const section of document.querySelectorAll( ".chart" ) ) section.hidden = !loans.length;
		$( `[name=style][value=${ state.columns ? "columns" : "curves" }]` ).checked = true;
		$( `[name=stacked][value=${ state.stacked ? "yes" : "no" }]` ).checked = true;
		$( "#zoom" ).value = state.zoom;
		if ( !loans.length ) return;

		const { first, span } = period( loans );
		const shown = Math.min( state.zoom || span, span );
		state.pan = Math.min( state.pan, span - shown );
		const pan = $( "#pan" );
		pan.hidden = shown === span;
		pan.max = span - shown;
		pan.value = state.pan;

		for ( const { chart, key } of charts ) {
			chart.render( {
				from: first + state.pan,
				to: first + state.pan + shown - 1,
				columns: state.columns,
				stacked: state.stacked,
				selected: state.selectedAt,
				range: state.range ?? null,
				series: chartSeries( loans, key ),
			} );
		}
	}

	/** Totals paid over the period chosen on a graph, for the displayed loans */
	function renderPeriod ( ) {
		const range = state.range;
		const card = $( "#period" );
		card.hidden = !visibleLoans( ).length;
		card.querySelector( "h2" ).textContent = range
			? `${ dateText( range.from ) } to ${ dateText( range.to ) }, ${ range.to - range.from + 1 } month${ range.to > range.from ? "s" : "" }`
			: "Totals over a period";
		$( "#clear-period" ).hidden = !range;
		card.querySelector( ".hint" ).hidden = Boolean( range );
		card.querySelector( ".scroll" ).hidden = !range;
		if ( !range ) return;

		const lines = visibleLoans( ).map( loan => {
			const rows = actual( loan ).rows.filter( row => row.at >= range.from && row.at <= range.to );
			return { loan, rows };
		} ).filter( line => line.rows.length );
		const columns = [ "payment", "interest", "principal", "early", "penalty" ];
		const totals = rows => {
			const sums = columns.map( key => rows.reduce( ( total, row ) => total + row[ key ], 0 ) );
			return [ ...sums, sums[ 0 ] + sums[ 3 ] + sums[ 4 ] ];
		};
		const cells = ( name, rows, owed ) => [ name, ...totals( rows ).map( money ), money( owed ) ];

		const body = lines.map( ( { loan, rows } ) =>
			tableRow( "td", cells( el( "span", { }, swatch( loan ), loan.name ), rows, rows.at( -1 ).balance ) ) );
		if ( lines.length > 1 ) {
			body.push( tableRow( "td", cells( "Total", lines.flatMap( line => line.rows ), lines.reduce( ( sum, line ) => sum + line.rows.at( -1 ).balance, 0 ) ), "total" ) );
		}
		if ( !lines.length ) body.push( tableRow( "td", [ "No payment in this period" ] ) );
		card.querySelector( "table" ).replaceChildren(
			el( "thead", { }, tableRow( "th", [ "Loan", "Payments", "Interest", "Principal", "Early repayments", "Penalties", "Total paid", "Still owed after" ] ) ),
			el( "tbody", { }, ...body ) );
	}
	$( "#clear-period" ).addEventListener( "click", ( ) => { state.range = null; update( ); } );

	const tableRow = ( tag, cells, className = "" ) => el( "tr", { className }, ...cells.map( cell => el( tag, { }, cell ) ) );

	/** Head and body of the month by month table */
	const scheduleTable = loan => [
		el( "thead", { }, tableRow( "th", [ "Month", "Rate", "Payment", "Interest", "Principal", "Early repayment", "Penalty", "Remaining" ] ) ),
		el( "tbody", { }, ...actual( loan ).rows.map( row => tableRow( "td", [
			dateText( row.at ), `${ row.rate }%`, money( row.payment ), money( row.interest ), money( row.principal ),
			row.early ? money( row.early ) : "", row.penalty ? money( row.penalty ) : "", money( row.balance ),
		], `${ loan.changes.some( c => c.at === row.at ) ? "changed" : "" } ${ row.at % 12 === 11 ? "year-end" : "" }` ) ) ),
	];

	function renderSchedule ( ) {
		const loan = selectedLoan( ), details = $( "#schedule" );
		details.querySelector( "summary" ).textContent = `Payment table: ${ loan.name }`;
		if ( details.open ) details.querySelector( "table" ).replaceChildren( ...scheduleTable( loan ) );
	}

	// ---- PDF export: the browser prints a report built for the occasion

	const REPORT_WIDTH = 703; // printable width of an A4 page, in CSS pixels

	/** Both graphs for the given loans: cumulative curves over their whole duration */
	function reportCharts ( loans ) {
		const { first, span } = period( loans );
		return [ [ "Remaining principal (€)", "balance" ], [ "Monthly payments (€)", "payment" ] ].flatMap( ( [ title, key ] ) => {
			const container = el( "div" );
			createChart( container, { label: title, step: key === "payment" } ).render( {
				from: first, to: first + span - 1, width: REPORT_WIDTH,
				columns: false, stacked: true, selected: null, series: chartSeries( loans, key ),
			} );
			return [ el( "h2", { }, title ), $( `.chart:has( #${ key }-chart ) .shades` ).cloneNode( true ), container ];
		} );
	}

	function loanReport ( loan ) {
		const section = el( "section", { },
			el( "h1", { }, swatch( loan ), loan.name ),
			el( "p", { className: "hint" }, `${ money( loan.amount ) } at ${ loan.rate }% over ${ loan.months } months, first payment in ${ dateText( loan.start ) }` ),
			el( "div", { className: "tiles" }, ...tiles( [ loan ] ) ) );
		if ( loan.changes.length ) {
			section.append( el( "h2", { }, "Changes" ), el( "ul", { }, ...loan.changes.map( change => {
				const { action, details } = describeChange( loan, change );
				return el( "li", { }, `${ dateText( change.at ) }: ${ [ action, ...details ].join( ". " ) }` );
			} ) ) );
		}
		section.append( ...reportCharts( [ loan ] ), el( "h2", { }, "Payment table" ), el( "table", { className: "schedule" }, ...scheduleTable( loan ) ) );
		return section;
	}

	function overviewReport ( loans ) {
		return el( "section", { },
			el( "h1", { }, "Loans overview" ),
			el( "p", { className: "hint" }, `Simulation of ${ day }` ),
			el( "div", { className: "tiles" }, ...tiles( loans ) ),
			el( "table", { className: "loans" },
				el( "thead", { }, tableRow( "th", [ "Loan", "Amount", "Initial rate", "First payment", "Last payment", "Initial monthly payment", "Interest", "Penalties" ] ) ),
				el( "tbody", { }, ...loans.map( loan => {
					const { rows, end, interest, penalty } = actual( loan );
					const name = el( "span", { }, swatch( loan ), loan.name );
					return tableRow( "td", [ name, money( loan.amount ), `${ loan.rate }%`, dateText( loan.start ), dateText( end ), money( rows[ 0 ].payment ), money( interest ), money( penalty ) ] );
				} ) ) ),
			...reportCharts( loans ) );
	}

	const pageTitle = document.title;
	// Also used when printing from the browser menu
	window.addEventListener( "beforeprint", ( ) => {
		if ( !state.loans.length ) return;
		$( "#report" ).replaceChildren( overviewReport( state.loans ), ...state.loans.map( loanReport ) );
		document.title = `loans-${ day }`; // suggested file name
	} );
	window.addEventListener( "afterprint", ( ) => {
		$( "#report" ).replaceChildren( );
		document.title = pageTitle;
	} );
	$( "#export-pdf" ).addEventListener( "click", ( ) => window.print( ) );

	$( "#schedule" ).addEventListener( "toggle", ( ) => selectedLoan( ) && renderSchedule( ) );
	$( "#toolbar" ).addEventListener( "input", event => {
		const { name, id, value } = event.target;
		if ( name === "style" ) state.columns = value === "columns";
		if ( name === "stacked" ) state.stacked = value === "yes";
		if ( id === "pan" ) state.pan = Number( value );
		if ( id === "zoom" ) {
			state.zoom = Number( value );
			// Centre the new period on the selected month
			const first = Math.min( ...visibleLoans( ).map( loan => loan.start ), state.selectedAt );
			state.pan = Math.max( 0, state.selectedAt - first - Math.floor( state.zoom / 2 ) );
		}
		update( );
	} );
	new ResizeObserver( ( ) => state.loans.length && renderCharts( ) ).observe( $( "main" ) );

	writeDate( loanFields, thisMonth );
	if ( state.selectedAt !== null ) writeDate( changeFields, state.selectedAt );
	update( );
} )( );
