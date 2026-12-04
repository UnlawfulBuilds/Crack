// Bundles the parts of three.js the site uses into one classic script
// (vendor/three.min.js) that exposes a global `THREE`. This keeps the site
// dependency-free at runtime and working from file:// or any static host.
import { build } from 'esbuild';

const entry = `
export {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, InstancedMesh,
  BufferGeometry, BufferAttribute, Float32BufferAttribute,
  MeshPhysicalMaterial, MeshStandardMaterial, MeshBasicMaterial,
  CanvasTexture, Color, Vector2, Vector3, Quaternion, Matrix4, Euler,
  SphereGeometry, TorusGeometry, CylinderGeometry, PlaneGeometry, CircleGeometry,
  DirectionalLight, AmbientLight, PointLight,
  PMREMGenerator, SRGBColorSpace, ACESFilmicToneMapping, DoubleSide, BackSide,
  AdditiveBlending, DynamicDrawUsage, RepeatWrapping, ClampToEdgeWrapping,
  FrontSide, NoColorSpace, MathUtils
} from 'three';
`;

await build({
  stdin: { contents: entry, resolveDir: process.cwd(), loader: 'js' },
  bundle: true,
  minify: true,
  format: 'iife',
  globalName: 'THREE',
  target: ['es2019'],
  outfile: '../vendor/three.min.js',
  legalComments: 'none',
  banner: { js: '/* three.js (MIT) — bundled for Crack Santy. https://threejs.org */' },
});
console.log('built ../vendor/three.min.js');
