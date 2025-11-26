import * as THREE from  './three.module.js';

export default class LoanDisplay extends THREE.Object3D {
	#loan;

	constructor ( loan ) {
		super( );

		this.#loan = loan;

		
	}

	#initialize ( ) {

	}
}