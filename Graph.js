import * as THREE from './three.module.js';


export default class Graph extends THREE.Object3D {
	#values = [];
	#color = new THREE.Color( );
	#line;

	constructor ( values = [], color = [1, 0, 0] ) {
		super( );

		this.#values.push( ...values );
		this.#color.fromArray( color );
	}

	#createGraphLine ( ) {
		const points = this.#values.map( (y, i) => new THREE.Vector3( i, y, 0) );
		const geometry = new THREE.BufferGeometry( ).setFromPoints( points );
		const material = new THREE.LineBasicMaterial( { color: this.#color } );
		this.#line = new THREE.Line( geometry, material ); 
	}


	setValues ( values ) {
		this.#values.length = 0;
		this.#values.push( ...values );
	}

	setColor ( color = [1, 0, 0 ] ) {
		this.#color.fromArray( color );

	}
}