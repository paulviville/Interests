import * as THREE from  './three.module.js';

export default class GraphDisplay extends THREE.Object3D {
	#array = [ ];
	#quads = [ ];
	#scaling = 1;
	#color;

	constructor ( array, scaling = 1, color = 0x0066DD ) {
		super( );

		this.#scaling = scaling;
		this.#color = color;
		this.add(new THREE.AxesHelper())
		this.#array.push( ...array );

		this.#initialize( );
	}

	#initialize ( ) {
		const color = new THREE.Color(this.#color);
		const material = new THREE.MeshBasicMaterial( { color: this.#color } );
		const geometry = new THREE.PlaneGeometry( 1, 1 );
		const edgeGeometry = new THREE.EdgesGeometry( geometry );
		//const edgeMaterial = new THREE.LineBasicMaterial( );
		//for ( const value of this.#array ) {
		for ( let i = 0; i < this.#array.length; ++i ) {
			const value = this.#array[ i ];

			const valueGroup = new THREE.Group( );
			valueGroup.month = i;
			const valueQuad = new THREE.Mesh( geometry, material.clone() );
			//valueQuad.material.color.r *= 1 + ( i % 12 ) / 6;
			//valueQuad.material.color.g *= 1 + ( i % 12 ) / 6;
			//valueQuad.material.color.b *= 1 + ( i % 12 ) / 6;
			const t = (i % 12) / 11;

			valueQuad.material.color.r *= (0.9 + 1.4 * t);
			valueQuad.material.color.g *= (0.9 + 1.4 * t) * 0.9;
			valueQuad.material.color.b *= 1;
			//valueQuad.position.set( i, 0, 0 );
			const valueEdge = new THREE.LineSegments( edgeGeometry );
			valueGroup.add( valueQuad );
			//valueGroup.add( valueEdge );
			
			this.#quads.push(valueQuad)
			 
			const scaled = value * this.#scaling;
			valueGroup.position.set( i + 0.5, scaled / 2, 0 );
			valueGroup.scale.set( 0.99, scaled, 1);
			

			this.add( valueGroup );
		}
	}

	get quads ( ) {
		return this.#quads;
	}
}

