import GraphDisplay from './GraphDisplay.js';
import { GUI } from './lil-gui.module.min.js'; 
import Loan from './Loan.js';
import * as THREE from  './three.module.js';

// const gui = new GUI()

const loan25 = new Loan( 146, 300, 3.55 );
//const loan20 = new Loan( 352080, 240, 3.10 );
//loan25.log( false, false );
//loan20.log( false, false );

// const loan3 = new Loan( 146000, 300, 2.55 );
const loan20 = new Loan( 146000, 300, 3.55 );
 loan20.log(false, false)
// loan4.log()

loan20.earlyRepayment( 27, 15000, true );
loan20.computePayments( 300 );
 loan20.log(false, false)
//loan20.earlyRepayment( 72, 35000, true );
//loan20.computePayments( 300 );
//loan20.earlyRepayment( 108, 35000, true );
//loan20.computePayments( 300 );
//loan20.earlyRepayment( 144, 35000, false );
//loan20.computePayments( 300 );

const renderer = new THREE.WebGLRenderer( { antialias: true } );
renderer.autoClear = false;
renderer.setPixelRatio( window.devicePixelRatio );
renderer.setSize( window.innerWidth, window.innerHeight );

const canvas = renderer.domElement;
document.body.appendChild( canvas );

const scene = new THREE.Scene( );
scene.background = new THREE.Color( 0xAAAAAA );


const aspect = window.innerWidth / window.innerHeight;
const frustumSize = 80 / 2;
const camera = new THREE.OrthographicCamera( - frustumSize * aspect, frustumSize * aspect, frustumSize, - frustumSize, -1, 100 );
camera.position.set(120, 20, 0)
const gridHelper = new THREE.GridHelper(1200, 100)
gridHelper.lookAt(0, 1, 0)
gridHelper.position.z = -0.1
scene.add(gridHelper)


function animationLoop ( t ) {

	renderer.render( scene, camera );
}

renderer.setAnimationLoop( animationLoop );


function onWindowResize( ) {
	const aspect = window.innerWidth / window.innerHeight;
	camera.left = - frustumSize * aspect;
	camera.right = frustumSize * aspect;
	camera.top = frustumSize;
	camera.bottom = - frustumSize;

	camera.updateProjectionMatrix( );
	renderer.setSize( window.innerWidth, window.innerHeight );
}

window.addEventListener( 'resize', onWindowResize );






const balances20 = new GraphDisplay( loan20.balances, 0.0001 );
const interests20 = new GraphDisplay( loan20.interests, 0.01, 0xBB5500 );
interests20.position.y -= 10
scene.add( balances20 );
scene.add( interests20 );



const mouse = new THREE.Vector2( );
const raycaster = new THREE.Raycaster();

function setMouse ( x, y ) {
	mouse.x = ( x / window.innerWidth ) * 2 - 1;
	mouse.y = - ( y / window.innerHeight ) * 2 + 1;
}


let previous = null;
let previousColor = new THREE.Color();
function onMouseMove ( { clientX, clientY } ) {
	setMouse( clientX, clientY );
	raycaster.setFromCamera(mouse, camera);
	const intersects = raycaster.intersectObjects(balances20.quads, true);
	console.log(intersects[0]?.object.parent.month);
	
	if ( previous ) {
		previous.material.color.copy(previousColor)
		//previousColor.copy()
		//previous.material.color = new THREE.Color( 0x0055BB );
		previous = null;
	}
	if ( intersects[0] ) {
		previous = intersects[0].object.parent.children[0];
		previousColor.copy(previous.material.color);
		previous.material.color = new THREE.Color( 0xFF5500 );

	}
}

function onMouseDown ( { button, clientX, clientY } ) {
	//const button = event.button;
	scene.updateMatrixWorld(true);
	setMouse( clientX, clientY );
	raycaster.setFromCamera(mouse, camera);
	//balances20.updateMatrixWorld(true)
	const intersects = raycaster.intersectObjects(balances20.quads, true);
	const month = intersects[0]?.object.parent.month;
	if ( month !== undefined ) {
		loan20.logMonth(month);
	} 
}

document.addEventListener( 'mousemove', onMouseMove );
document.addEventListener( 'pointerdown', onMouseDown );
