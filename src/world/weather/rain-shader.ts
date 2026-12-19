// GLSL for the rain streaks: drops wrapped into a box around the camera, drawn as camera-facing ribbons.

export const RAIN_VERTEX_SHADER = /* glsl */ `
      uniform vec3 uOff, uCam, uBox, uDir;
      uniform float uRain, uPx;
      attribute vec2 aCorner;
      attribute float aRand;
      varying float vA;
      varying vec2 vC;
      void main() {
        // drops are anchored in the world and wrapped into a box around the camera
        vec3 wp = mod(position * uBox + uOff - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
        float len = 0.8 + fract(aRand * 37.0) * 0.7;
        vec3 p = wp - uDir * len * aCorner.y;
        vec3 toCam = uCam - p;
        float d = length(toCam);
        // never thinner than about one pixel; far streaks get fainter instead of thinner
        float w = max(0.009, d * uPx * 1.3);
        p += normalize(cross(uDir, toCam)) * aCorner.x * w * 0.5;
        float hd = length(wp.xz - uCam.xz);
        // a storm puts out the last ~22% of the drops (uRain runs to 1.28)
        float keep = aRand * 1.28 < uRain ? 1.0 : 0.0;
        vA = smoothstep(0.9, 2.6, d)
           * (1.0 - smoothstep(uBox.x * 0.32, uBox.x * 0.5, hd))
           * (1.0 - smoothstep(uBox.y * 0.36, uBox.y * 0.5, abs(wp.y - uCam.y)))
           * mix(0.5, 1.0, 0.009 / w);
        vC = aCorner;
        gl_Position = keep > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`;

export const RAIN_FRAGMENT_SHADER = /* glsl */ `
      uniform vec3 uColor;
      varying float vA;
      varying vec2 vC;
      void main() {
        // bright head, fading tail, soft across the width
        float a = vA * (1.0 - vC.y) * (1.0 - vC.y * 0.3) * (1.0 - abs(vC.x) * 0.5) * 0.45;
        gl_FragColor = vec4(uColor, a);
      }`;
