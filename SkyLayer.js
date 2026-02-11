import * as THREE from 'three';

export class SkyLayer {
    constructor({ tiles, radius, intensity, hueShift, parallax = 1.0, layerId = 0 }) {
        this.tiles = tiles;
        this.radius = radius;
        this.intensity = intensity;
        this.hueShift = hueShift;
        this.parallax = parallax;
        this.layerId = layerId;

        const geometry = new THREE.SphereGeometry(radius, 96, 96);
        
        // load the colorbox texture and expose it to the shader
        const loader = new THREE.TextureLoader();
        this.texture = loader.load('colorbox-snap-1769913323454 (1).png');
        this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
        this.texture.minFilter = THREE.LinearMipMapLinearFilter;
        this.texture.magFilter = THREE.LinearFilter;

        this.material = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            transparent: true,
            depthWrite: false,
            uniforms: {
                uTime: { value: 0 },
                uTiles: { value: tiles },
                uIntensity: { value: intensity },
                uHueShift: { value: hueShift },
                uGlitch: { value: 1.0 },
                uTex: { value: this.texture },
                uRadius: { value: radius },
                uParallax: { value: parallax },
                uLayerId: { value: layerId }
            },
            vertexShader: `
                varying vec2 vUv;
                varying vec3 vWorldPos;
                varying float vRadial;
                
                uniform float uTime;
                uniform float uGlitch;
                uniform float uRadius;
                uniform float uParallax;
                uniform float uLayerId;

                // Simple hash
                float hash(float n) { return fract(sin(n) * 43758.5453123); }

                void main() {
                    vUv = uv;

                    // base position
                    vec3 pos = position;

                    // radial factor for tunnel-like wobble
                    float r = length(pos) / uRadius;
                    vRadial = r;

                    // time-based swirl around Y axis
                    float swirl = uTime * (0.3 + 0.1 * uLayerId) + r * 4.0;
                    float cs = cos(swirl);
                    float sn = sin(swirl);
                    mat2 rot = mat2(cs, -sn, sn, cs);
                    pos.xz = rot * pos.xz;

                    // breathing radius
                    float breath = 1.0 + 0.15 * sin(uTime * 2.0 + uLayerId * 3.14159);
                    pos *= breath;

                    // layered sine displacements
                    float wobbleAmt = (0.2 + 0.3 * uParallax) * (1.0 + (uGlitch - 1.0) * 0.8);
                    pos.x += sin(uTime * 3.1 + pos.y * 0.6 + uLayerId * 7.7) * wobbleAmt * 10.0 * r;
                    pos.y += cos(uTime * 2.7 + pos.z * 0.8 + uLayerId * 5.3) * wobbleAmt * 10.0 * r;
                    pos.z += sin(uTime * 4.3 + pos.x * 0.4 + uLayerId * 9.1) * wobbleAmt * 10.0 * r;

                    // extra glitchy stretch along view when glitching
                    float g = max(uGlitch - 1.0, 0.0);
                    if (g > 0.0) {
                        float spike = sin(uTime * 40.0 + pos.y * 10.0) * 0.5 + 0.5;
                        spike *= g;
                        pos *= (1.0 + spike * 0.4);
                    }

                    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
                    vWorldPos = worldPos.xyz;

                    gl_Position = projectionMatrix * viewMatrix * worldPos;
                }
            `,
            fragmentShader: `
                varying vec2 vUv;
                varying vec3 vWorldPos;
                varying float vRadial;

                uniform float uTime;
                uniform float uTiles;
                uniform float uIntensity;
                uniform float uHueShift;
                uniform float uGlitch;
                uniform sampler2D uTex;
                uniform float uRadius;
                uniform float uParallax;
                uniform float uLayerId;

                // HSV to RGB helper
                vec3 hsv2rgb(vec3 c) {
                    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
                    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
                    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
                }

                float hash(vec2 p) {
                    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
                }

                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    float a = hash(i);
                    float b = hash(i + vec2(1.0, 0.0));
                    float c = hash(i + vec2(0.0, 1.0));
                    float d = hash(i + vec2(1.0, 1.0));
                    vec2 u = f * f * (3.0 - 2.0 * f);
                    return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
                }

                void main() {
                    // project world position into pseudo-UV for tunnel swirl
                    vec3 dir = normalize(vWorldPos);
                    float polar = atan(dir.z, dir.x) / (2.0 * 3.14159265) + 0.5;
                    float height = dir.y * 0.5 + 0.5;

                    // base uv from spherical coordinates mixed with mesh uv
                    vec2 uv = mix(vUv, vec2(polar, height), 0.7);

                    // rotate uv around center for spinning tunnel
                    float spinSpeed = 0.25 + 0.12 * uLayerId;
                    float angle = uTime * spinSpeed * (1.0 + (uGlitch - 1.0) * 2.0);
                    float cs = cos(angle);
                    float sn = sin(angle);
                    vec2 ctr = vec2(0.5);
                    vec2 rel = uv - ctr;
                    rel = mat2(cs, -sn, sn, cs) * rel;
                    uv = rel + ctr;

                    // tile id and intra-tile uv
                    vec2 tiled = uv * uTiles;
                    vec2 tileId = floor(tiled);
                    vec2 tileUv = fract(tiled);

                    // jitter tile grid when glitching
                    float g = max(uGlitch - 1.0, 0.0);
                    float tileJitter = g * 0.35;
                    tileUv += (noise(tileId + uTime * 10.0) - 0.5) * tileJitter;

                    // colorbox texture samples with slight chromatic offsets
                    float texScroll = uTime * (0.05 + 0.02 * uLayerId);
                    vec2 scroll = vec2(texScroll, -texScroll) * 0.5;
                    vec2 texBase = fract(tileUv + scroll);
                    vec2 texR = texBase + vec2(0.003, 0.0) * (1.0 + g * 3.0);
                    vec2 texG = texBase + vec2(0.0, -0.003) * (1.0 + g * 3.0);
                    vec2 texB = texBase + vec2(-0.003, 0.003) * (1.0 + g * 3.0);

                    float texRVal = texture2D(uTex, texR).r;
                    float texGVal = texture2D(uTex, texG).g;
                    float texBVal = texture2D(uTex, texB).b;
                    vec3 texColor = vec3(texRVal, texGVal, texBVal);

                    // pseudo-random hue per tile
                    float hSeed = hash(tileId + uHueShift * 17.0);
                    float hue = fract(hSeed + uHueShift + uTime * 0.15);
                    float sat = 0.85;
                    float val = 0.85 * uIntensity;
                    vec3 rainbow = hsv2rgb(vec3(hue, sat, val));

                    // glitch-driven hue shakes
                    if (g > 0.0) {
                        float shake = noise(tileId * 5.0 + uTime * 60.0);
                        hue = fract(hue + shake * 0.4 * g);
                        val += shake * 0.6 * g;
                        rainbow = hsv2rgb(vec3(hue, sat, val));
                    }

                    // grid / tile borders
                    vec2 grid = fract(tiled);
                    float borderSize = mix(0.07, 0.03, uParallax);
                    float borderX = smoothstep(0.0, borderSize, min(grid.x, 1.0 - grid.x));
                    float borderY = smoothstep(0.0, borderSize, min(grid.y, 1.0 - grid.y));
                    float borderMask = borderX * borderY;

                    // radial vignette to emphasize tunnel center
                    float radial = clamp(vRadial, 0.0, 1.5);
                    float vignette = smoothstep(1.5, 0.0, radial);

                    // scanline / banding along height
                    float scan = sin((uv.y + uLayerId * 0.37) * 120.0) * 0.5 + 0.5;
                    float pulse = sin(uTime * 5.0 + uLayerId * 2.0) * 0.5 + 0.5;
                    float scanMask = mix(0.7, 1.3, scan * pulse);

                    // combine texture and rainbow
                    vec3 mixColor = mix(rainbow * 0.7, texColor * 1.5, 0.75);
                    mixColor *= borderMask * 1.2;

                    // add glowing center pulse
                    float centerGlow = pow(1.0 - radial, 2.5) * (1.0 + g * 2.5);
                    vec3 glowColor = hsv2rgb(vec3(fract(uHueShift + uTime * 0.1 + uLayerId * 0.2), 1.0, 1.5));
                    mixColor += glowColor * centerGlow * 1.3;

                    // glitch stripes
                    if (g > 0.0) {
                        float stripe = step(0.98, fract(uv.y * 50.0 + uTime * 20.0));
                        float stripe2 = step(0.95, fract(uv.x * 80.0 - uTime * 30.0));
                        float glitchLine = max(stripe, stripe2) * g;
                        mixColor *= 1.0 + glitchLine * 2.0;
                    }

                    // intensity, vignette, scan
                    mixColor *= (0.5 + vignette * 1.5) * scanMask;

                    // final clamp - keep things bright but avoid blowing out to white
                    mixColor = clamp(mixColor, 0.0, 1.5);

                    gl_FragColor = vec4(mixColor, 1.0);
                }
            `
        });

        this.mesh = new THREE.Mesh(geometry, this.material);
    }

    update(time, glitch) {
        this.material.uniforms.uTime.value = time;
        this.material.uniforms.uGlitch.value = glitch;
    }
}