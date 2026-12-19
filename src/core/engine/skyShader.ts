// Patches three.js's physical Sky shader: brightness gain and roll-off, twilight and night colours, stars, overcast.
import * as THREE from 'three';
import type { Sky } from 'three/examples/jsm/objects/Sky.js';

/**
 * The physical sky can output brightness in the hundreds near the sun, which
 * blows out bloom and makes metal look white. Scale it and cap it.
 */
// ======================================================================
// [atmosphere] sky shader patch: gain/roll-off, twilight + night sky, stars, overcast.
// All these uniforms are driven by src/world/atmosphere.ts (time of day, region mood, rain).
// ======================================================================
export function tameSky(skyObject: Sky, gain: number, max: number, hasStars: boolean) {
  const material = skyObject.material;
  Object.assign(material.uniforms, {
    uSkyGain: { value: gain },
    uSkyMax: { value: max },
    uNight: { value: 0 },
    uNightZen: { value: new THREE.Color(0.006, 0.012, 0.034) },
    uNightHor: { value: new THREE.Color(0.03, 0.045, 0.09) },
    uGlow: { value: new THREE.Color(0, 0, 0) },
    uStars: { value: 0 },
    uOvercast: { value: 0 },
    uOverCol: { value: new THREE.Color(0.5, 0.53, 0.58) },
  });
  material.fragmentShader =
    /* glsl */ `uniform float uSkyGain, uSkyMax, uNight, uStars, uOvercast;
uniform vec3 uNightZen, uNightHor, uGlow, uOverCol;
float starHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
` +
    material.fragmentShader
      .replace(
        '// Clouds',
        // twilight and night are painted under the clouds, so the clouds still cut dark shapes into the stars
        `{
       float up = max(direction.y, 0.0);
       vec3 night = mix(uNightHor, uNightZen, pow(up, 0.55));
       // afterglow: a warm band on the horizon toward the set sun
       vec2 sd = normalize(vSunDirection.xz + 1e-5), dd = normalize(direction.xz + 1e-5);
       float toward = max(dot(sd, dd), 0.0);
       night += uGlow * (0.35 + 0.65 * toward * toward) * exp(-up * 7.0);
       texColor += night * uNight;
       ${
         hasStars
           ? `if (uStars > 0.001 && direction.y > 0.0) {
         vec3 sp = direction * 210.0;
         vec3 cell = floor(sp);
         float h = starHash(cell);
         if (h > 0.972) {
           vec3 c = cell + 0.25 + 0.5 * vec3(starHash(cell + 7.1), starHash(cell + 3.7), starHash(cell + 1.3));
           float d = length(sp - c);
           float tw = 0.65 + 0.35 * sin(time * (1.3 + 3.0 * h) + h * 400.0);
           float b = smoothstep(0.3, 0.0, d) * (h - 0.972) * 36.0 * tw;
           texColor += vec3(0.75, 0.82, 1.0) * b * uStars * smoothstep(0.0, 0.25, direction.y) * 0.5;
         }
       }`
           : ''
       }
     }
     // Clouds`,
      )
      .replace(
        'gl_FragColor = vec4( texColor, 1.0 );',
        `vec3 skyC = texColor * uSkyGain;
     float skyL = dot(skyC, vec3(0.2126, 0.7152, 0.0722));
     // soft roll-off that keeps the hue: bright sky near the sun stays golden instead of clipping to white
     skyC *= uSkyMax / (uSkyMax + max(skyL - uSkyMax * 0.5, 0.0));
     // overcast (rain, haunted places): pull toward a soft grey that keeps a little of its own gradient
     float skyO = dot(skyC, vec3(0.2126, 0.7152, 0.0722));
     skyC = mix(skyC, uOverCol * (0.75 + 0.6 * skyO), uOvercast * 0.88);
     gl_FragColor = vec4( skyC, 1.0 );`,
      );
  material.needsUpdate = true;
}
