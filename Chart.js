/**
 * SVG time chart, one value per loan and per month.
 *
 * render( model ) with model:
 *   series:   [ { id, name, color, start, values: [ ], lower: [ ], extra: [ ], marks: [ month ] } ]
 *             `lower` is optional: the part of each value drawn darker, at the bottom
 *             `extra` is optional: an amount on top of each value, shown as a dashed line.
 *             Cumulative loans share one dashed line, for their total.
 *   from, to: displayed months (inclusive)
 *   columns:  columns or curves
 *   stacked:  cumulative or separate. Separate loans get one panel each, except plain curves.
 *   selected: highlighted month or null
 *   range:    highlighted period { from, to } or null
 *   width:    optional, for a chart that is not displayed yet. Default: the width of its container.
 */
( function ( ) {
	const NS = "http://www.w3.org/2000/svg";
	const MARGIN = { left: 56, right: 14, top: 10, bottom: 26 };
	const HEIGHT = 230;
	const MONTHS = [ "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" ];

	function svgNode ( tag, attributes, parent, text ) {
		const node = document.createElementNS( NS, tag );
		for ( const key in attributes ) node.setAttribute( key, attributes[ key ] );
		if ( text !== undefined ) node.textContent = text;
		parent.append( node );
		return node;
	}

	/** Round axis step giving at most `count` intervals */
	function niceStep ( max, count ) {
		const raw = max / count;
		const power = 10 ** Math.floor( Math.log10( raw ) );
		return power * [ 1, 2, 2.5, 5, 10 ].find( m => m * power >= raw * 0.999999 );
	}

	function axisNumber ( value, max ) {
		if ( value === 0 ) return "0";
		if ( max >= 1e6 ) return `${ +( value / 1e6 ).toFixed( 3 ) }M`;
		if ( max >= 1e4 ) return `${ +( value / 1e3 ).toFixed( 2 ) }K`;
		return ( +value.toFixed( 2 ) ).toLocaleString( "en" );
	}

	/**
	 * options: {
	 *   label, step: draw curves as steps, tooltip( month ): Node,
	 *   onHover( month | null ), onSelect( month, loanId | null ),
 *   onRange( { from, to } | null, done ): while dragging across the chart, and once when released
	 * }
	 */
	function createChart ( container, options ) {
		container.className = "plot";
		const svg = svgNode( "svg", {
			tabindex: 0, role: "group",
			"aria-label": `${ options.label }. Use the left and right arrows to read months, Enter to select one, Shift and the arrows to total a period.`,
		}, container );
		const tooltip = document.createElement( "div" );
		tooltip.className = "tooltip";
		tooltip.hidden = true;
		tooltip.setAttribute( "role", "status" );
		container.append( tooltip );

		let model, panels, slot, x, band, hoverLine, hovered = null;
		let drag = null; // { anchor, startX, moved } while the pointer is down
		let keyAnchor = null; // first month of a period chosen with Shift and the arrows

		const isActive = ( s, at ) => at >= s.start && at < s.start + s.values.length;
		const valueAt = ( s, at ) => isActive( s, at ) ? s.values[ at - s.start ] : 0;
		const fullValueAt = ( s, at ) => valueAt( s, at ) + ( isActive( s, at ) && s.extra ? s.extra[ at - s.start ] : 0 );
		const verticalLine = at => panels.map( p => `M${ x( at ) } ${ p.top }V${ p.bottom }` ).join( "" );

		/** Highest value over the whole timeline, so the scale does not move when panning */
		function highest ( { series, stacked } ) {
			const first = Math.min( ...series.map( s => s.start ) );
			const last = Math.max( ...series.map( s => s.start + s.values.length - 1 ) );
			let max = 0;
			for ( let at = first; at <= last; ++at ) {
				const values = series.map( s => fullValueAt( s, at ) );
				max = Math.max( max, stacked ? values.reduce( ( a, b ) => a + b, 0 ) : Math.max( ...values ) );
			}
			return max || 1;
		}

		function render ( newModel ) {
			model = newModel;
			const { series, from, to, columns, stacked } = model;
			const width = model.width ?? Math.max( 260, container.clientWidth );
			slot = ( width - MARGIN.left - MARGIN.right ) / ( to - from + 1 );
			x = at => MARGIN.left + ( at - from + 0.5 ) * slot;

			// Panels share one vertical scale so that loans stay comparable
			const split = !stacked && series.length > 1 && ( columns || series.some( s => s.lower ) );
			const groups = split ? series.map( s => [ s ] ) : [ series ];
			const panelHeight = split ? Math.max( 80, HEIGHT / groups.length ) : HEIGHT;
			const max = highest( model );
			const step = niceStep( max, split ? 3 : 5 );
			const top = Math.ceil( max / step - 1e-9 ) * step;

			svg.replaceChildren( );
			band = svgNode( "g", { }, svg ); // behind everything else
			let offset = split ? 0 : MARGIN.top;
			panels = groups.map( group => {
				if ( split ) {
					offset += 32;
					svgNode( "text", { x: MARGIN.left, y: offset - 8, class: "name" }, svg, group[ 0 ].name );
				}
				const panel = { top: offset, bottom: offset + panelHeight, layers: [ ] };
				const y = value => panel.bottom - value / top * panelHeight;

				for ( let i = 0; i <= Math.round( top / step ); ++i ) {
					const py = y( i * step );
					svgNode( "line", { x1: MARGIN.left, x2: width - MARGIN.right, y1: py, y2: py, stroke: i ? "var(--grid)" : "var(--axis)" }, svg );
					svgNode( "text", { x: MARGIN.left - 8, y: py + 4, "text-anchor": "end" }, svg, axisNumber( i * step, top ) );
				}

				const base = new Map( );
				for ( const s of group ) {
					const points = [ ];
					for ( let at = Math.max( from, s.start ); at <= to && isActive( s, at ); ++at ) {
						const low = stacked ? base.get( at ) ?? 0 : 0;
						const high = low + valueAt( s, at );
						base.set( at, high );
						points.push( { at, low: y( low ), high: y( high ), middle: s.lower && y( low + s.lower[ at - s.start ] ), full: y( low + fullValueAt( s, at ) ) } );
					}
					panel.layers.push( { s, points } );
				}
				for ( const layer of panel.layers ) ( columns ? drawColumns : drawCurve )( layer );
				if ( stacked ) drawExtra( group, y );
				else for ( const s of group ) drawExtra( [ s ], y );
				for ( const layer of panel.layers ) drawMarks( layer );
				offset = panel.bottom;
				return panel;
			} );

			drawDates( offset, width );
			svg.setAttribute( "viewBox", `0 0 ${ width } ${ offset + MARGIN.bottom }` );
			svg.setAttribute( "height", offset + MARGIN.bottom );

			if ( model.selected !== null && model.selected >= from && model.selected <= to ) {
				svgNode( "path", { d: verticalLine( model.selected ), stroke: "var(--ink)", "stroke-width": 1.5 }, svg );
			}
			hoverLine = svgNode( "path", { stroke: "var(--ink-2)" }, svg );
			setRange( model.range );
			hover( null );
		}

		/** Shade the period on every panel */
		function setRange ( range ) {
			model.range = range;
			band.replaceChildren( );
			if ( !range || range.to < model.from || range.from > model.to ) return;
			const left = x( Math.max( range.from, model.from ) ) - slot / 2;
			const right = x( Math.min( range.to, model.to ) ) + slot / 2;
			for ( const p of panels ) {
				svgNode( "rect", { x: left, y: p.top, width: right - left, height: p.bottom - p.top, fill: "var(--ink)", "fill-opacity": 0.07 }, band );
				svgNode( "path", { d: `M${ left } ${ p.top }V${ p.bottom }M${ right } ${ p.top }V${ p.bottom }`, stroke: "var(--ink-2)", "stroke-dasharray": "2 3" }, band );
			}
		}

		function drawColumns ( { s, points } ) {
			const { series, stacked } = model;
			const index = series.indexOf( s );
			const w = Math.min( 24, slot - Math.min( 2, slot * 0.25 ) );
			const bar = ( at, bottom, top, radius ) => `M${ x( at ) - w / 2 } ${ bottom }V${ top + radius }q0 ${ -radius } ${ radius } ${ -radius }`
				+ `h${ w - 2 * radius }q${ radius } 0 ${ radius } ${ radius }V${ bottom }Z`;
			let whole = "", lower = "";
			for ( const { at, low, high, middle } of points ) {
				// Thin gap between stacked segments; only the top of the stack is rounded
				const bottom = stacked && low - high > 4 && series.slice( 0, index ).some( o => isActive( o, at ) ) ? low - 2 : low;
				const covered = stacked && series.slice( index + 1 ).some( o => isActive( o, at ) );
				const radius = w >= 8 && !covered ? Math.min( 4, bottom - high ) : 0;
				whole += bar( at, bottom, high, radius );
				// Follow the rounded corners when the upper part is thinner than them
				if ( s.lower ) lower += bar( at, bottom, Math.min( bottom, middle ), Math.max( 0, radius - ( middle - high ) ) );
			}
			svgNode( "path", { d: whole, fill: s.lower ? `color-mix(in srgb, ${ s.color } 40%, var(--surface))` : s.color }, svg );
			if ( s.lower ) svgNode( "path", { d: lower, fill: s.color }, svg );
		}

		function drawCurve ( { s, points } ) {
			if ( !points.length ) return;
			const line = key => points.flatMap( p => options.step
				? [ [ x( p.at ) - slot / 2, p[ key ] ], [ x( p.at ) + slot / 2, p[ key ] ] ]
				: [ [ x( p.at ), p[ key ] ] ] );
			const high = line( "high" );
			const fill = ( top, opacity ) => svgNode( "path", {
				d: `M${ top.concat( line( "low" ).reverse( ) ).join( "L" ) }Z`, fill: s.color, "fill-opacity": opacity,
			}, svg );
			if ( model.stacked || s.lower ) fill( high, 0.2 );
			if ( s.lower ) fill( line( "middle" ), 0.4 );
			svgNode( "path", {
				d: `M${ high.join( "L" ) }`, fill: "none", stroke: s.color,
				"stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round",
			}, svg );
		}

		/** Dashed line for the total of the given loans, extra included */
		function drawExtra ( group, y ) {
			if ( !group.some( s => s.extra ) ) return;
			let d = "", drawing = false;
			for ( let at = model.from; at <= model.to; ++at ) {
				const active = group.some( s => isActive( s, at ) );
				if ( active ) d += `${ drawing ? "L" : "M" }${ x( at ) } ${ y( group.reduce( ( sum, s ) => sum + fullValueAt( s, at ), 0 ) ) }`;
				drawing = active;
			}
			svgNode( "path", {
				d, class: "extra", fill: "none", stroke: group.length > 1 ? "var(--ink-2)" : group[ 0 ].color,
				"stroke-width": 2, "stroke-dasharray": "6 4", "stroke-linejoin": "round",
			}, svg );
		}

		function drawMarks ( { s, points } ) {
			for ( const p of points ) {
				if ( !s.marks.includes( p.at ) ) continue;
				svgNode( "circle", { cx: x( p.at ), cy: p.high, r: 5, fill: s.color, stroke: "var(--surface)", "stroke-width": 2 }, svg );
			}
		}

		function drawDates ( y, width ) {
			const monthly = [ 1, 3, 6 ].find( n => n * slot >= 70 );
			const yearly = [ 1, 2, 5, 10, 20, 50 ].find( n => n * 12 * slot >= 46 ) ?? 100;
			const every = monthly ?? yearly * 12;
			for ( let at = Math.ceil( model.from / every ) * every; at <= model.to; at += every ) {
				const px = x( at );
				const year = Math.floor( at / 12 );
				svgNode( "line", { x1: px, x2: px, y1: y, y2: y + 4, stroke: "var(--axis)" }, svg );
				if ( px > width - ( monthly ? 28 : 16 ) ) continue; // would be cut off
				svgNode( "text", { x: px, y: y + 18, "text-anchor": "middle" }, svg, monthly ? `${ MONTHS[ at % 12 ] } ${ year }` : year );
			}
		}

		/** Show the crosshair. The tooltip only appears on the chart being used. */
		function hover ( at, withTooltip = false, py = 0 ) {
			if ( !model ) return;
			hovered = at;
			const visible = at !== null && at >= model.from && at <= model.to;
			hoverLine.setAttribute( "d", visible ? verticalLine( at ) : "" );
			tooltip.hidden = !( visible && withTooltip );
			if ( tooltip.hidden ) return;
			tooltip.replaceChildren( options.tooltip( at ) );
			const px = x( at );
			const fits = px + 14 + tooltip.offsetWidth <= container.clientWidth;
			const left = fits ? px + 14 : px - 14 - tooltip.offsetWidth;
			tooltip.style.transform = `translate(${ Math.max( 0, left ) }px, ${ Math.max( 0, py - tooltip.offsetHeight / 2 ) }px)`;
		}

		function locate ( event ) {
			const box = svg.getBoundingClientRect( );
			const at = model.from + Math.floor( ( event.clientX - box.left - MARGIN.left ) / slot );
			return { at: Math.min( model.to, Math.max( model.from, at ) ), py: event.clientY - box.top };
		}

		/** Loan under the pointer, or the closest one that month */
		function loanAt ( at, py ) {
			const panel = panels.find( p => py <= p.bottom ) ?? panels.at( -1 );
			let best = null, bestDistance = Infinity;
			for ( const { s, points } of panel.layers ) {
				const p = points.find( point => point.at === at );
				if ( !p ) continue;
				const distance = model.stacked ? Math.max( 0, p.high - py, py - p.low ) : Math.min( Math.abs( py - p.high ), Math.abs( py - p.full ) );
				if ( distance < bestDistance ) [ best, bestDistance ] = [ s.id, distance ];
			}
			return best;
		}

		const period = ( a, b ) => ( { from: Math.min( a, b ), to: Math.max( a, b ) } );

		// A click selects a month; a drag of a few pixels or more selects a period
		svg.addEventListener( "pointerdown", event => {
			if ( event.button !== 0 ) return;
			drag = { anchor: locate( event ).at, startX: event.clientX, moved: false };
			svg.setPointerCapture( event.pointerId );
		} );
		svg.addEventListener( "pointermove", event => {
			const { at, py } = locate( event );
			if ( drag && Math.abs( event.clientX - drag.startX ) > 6 ) {
				drag.moved = true;
				options.onRange( period( drag.anchor, at ), false );
			}
			options.onHover( at );
			hover( at, !drag?.moved, py );
		} );
		svg.addEventListener( "pointerup", event => {
			if ( !drag ) return;
			const { at, py } = locate( event );
			const { anchor, moved } = drag;
			drag = null;
			if ( moved ) return options.onRange( period( anchor, at ), true );
			const id = loanAt( at, py );
			if ( id !== null ) options.onSelect( at, id );
		} );
		svg.addEventListener( "pointercancel", ( ) => { drag = null; } );
		svg.addEventListener( "pointerleave", ( ) => drag || options.onHover( null ) );
		svg.addEventListener( "blur", ( ) => { keyAnchor = null; options.onHover( null ); } );
		svg.addEventListener( "keydown", event => {
			const move = { ArrowLeft: -1, ArrowRight: 1 }[ event.key ];
			const current = hovered ?? model.selected ?? model.from;
			if ( move ) {
				const at = Math.min( model.to, Math.max( model.from, current + move ) );
				if ( event.shiftKey ) {
					keyAnchor ??= current;
					options.onRange( period( keyAnchor, at ), true );
				} else keyAnchor = null;
				options.onHover( at );
				hover( at, true, panels[ 0 ].top + 60 );
			} else if ( event.key === "Enter" || event.key === " " ) {
				options.onSelect( current, null );
			} else if ( event.key === "Escape" && model.range ) {
				keyAnchor = null;
				options.onRange( null, true );
			} else return;
			event.preventDefault( );
		} );

		return { render, hover, setRange };
	}

	globalThis.createChart = createChart;
	globalThis.MONTH_NAMES = MONTHS;
} )( );
