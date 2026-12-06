import { LineSegments2 } from './LineSegments2.js';
import { LineGeometry } from '../LineGeometry.js';

import { Line2NodeMaterial } from '../../../../build/three.module.min.js?v=v1.0.101-e14d0fe';

class Line2 extends LineSegments2 {

	constructor( geometry = new LineGeometry(), material = new Line2NodeMaterial( { color: Math.random() * 0xffffff } ) ) {

		super( geometry, material );

		this.isLine2 = true;

		this.type = 'Line2';

	}

}

export { Line2 };
