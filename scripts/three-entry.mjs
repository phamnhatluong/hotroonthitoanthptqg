import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const exported = Object.assign({}, THREE, { RoomEnvironment });
if (typeof window !== 'undefined') {
  window.THREE = exported;
}
export default exported;
