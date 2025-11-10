import { GUI } from './lil-gui.module.min.js'; 
import Loan from './Loan.js';

// const gui = new GUI()

const loan25 = new Loan( 358080, 300, 3.4 );
const loan20 = new Loan( 358080, 240, 3.35 );
loan25.log( false, true );
loan20.log( false, true );

// const loan3 = new Loan( 146000, 300, 2.55 );
const loan4 = new Loan( 146000, 300, 3.55 );
// loan3.log()
// loan4.log()