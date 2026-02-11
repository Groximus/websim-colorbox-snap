import * as THREE from 'three';

export class SkyLayer {
    constructor({ tiles, radius, intensity, hueShift }) {
        this.tiles = tiles;
        this.radius = radius;
        this.intensity = intensity;
        this.hueShift = hueShift;

        const geometry = new THREE.SphereGeometry(radius, 64, 64);
        
        // load the colorbox texture and expose it to the shader
        const loader = new THREE.TextureLoader();
        this.texture = loader.load('colorbox-snap-1769913323454 (1).png');
        this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
        this.texture.minFilter = THREE.LinearMipMapLinearFilter;
        this.texture.magFilter = THREE.LinearFilter;

        this.material = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            transparent: true,
            uniforms: {
                uTime: { value: 0 },
                uTiles: { value: tiles },
                uIntensity: { value: intensity },
                uHueShift: { value: hueShift },
                uGlitch: { value: 1.0 },
                uTex: { value: this.texture }
            },
            vertexShader: `
                varying vec2 vUv;
                varying vec3 vNormal;
                varying vec3 vPosition;
                uniform float uTime;
                uniform float uGlitch;

                void main() {
                    vUv = uv;
                    vNormal = normal;
                    vPosition = position;
                    
                    vec3 pos = position;
                    // Wobble disabled
                    float wob = 0.0;
                    pos.x += sin(uTime * 2.5 + position.y) * (wob * 20.0);
                    pos.y += cos(uTime * 2.0 + position.z) * (wob * 20.0);
                    
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                }
            `,
            fragmentShader: `
                varying vec2 vUv;
                varying vec3 vPosition;
                uniform float uTime;
                uniform float uTiles;
                uniform float uIntensity;
                uniform float uHueShift;
                uniform float uGlitch;
                uniform sampler2D uTex;

                // HSV to RGB helper
                vec3 hsv2rgb(vec3 c) {
                    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
                    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
                    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
                }

                float hash(vec2 p) {
                    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
                }

                void main() {
                    // Spherical coordinates mapping for tiles
                    vec3 normPos = normalize(vPosition);
                    
                    // Use UV tiling to sample the provided colorbox texture
                    vec2 tiledUv = fract(vUv * uTiles);
                    vec2 id = floor(vUv * uTiles);
                    
                    // Sample the external colorbox image
                    vec2 texUv = fract(vUv * uTiles);
                    vec3 texColor = texture2D(uTex, texUv).rgb;

                    // Randomness per tile
                    float hSeed = hash(id);
                    float hue = fract(hSeed + uHueShift + uTime * 0.05);
                    
                    // Intensity adjustments
                    float sat = 0.8;
                    float val = 0.8 * uIntensity;
                    
                    // Glitch effect: shifting colors rapidly
                    if (uGlitch > 1.1) {
                        hue = fract(hue + hash(id + uTime) * 0.2);
                        val += hash(id - uTime) * 0.4;
                    }

                    // generate base color (kept for subtle blending)
                    vec3 baseColor = hsv2rgb(vec3(hue, sat, val));
                    
                    // Grid lines
                    vec2 grid = fract(vUv * uTiles);
                    float border = 0.05;
                    float mask = step(border, grid.x) * step(border, grid.y);

                    // Blend sampled texture with generated color for a richer pattern
                    vec3 color = mix(baseColor, texColor * 1.2, 0.85);

                    // Respect grid borders a bit to keep tile edges visible
                    color *= (mask * 0.9 + 0.1);

                    gl_FragColor = vec4(color, 1.0);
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