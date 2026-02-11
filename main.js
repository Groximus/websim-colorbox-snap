import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FilmPass } from 'three/addons/postprocessing/FilmPass.js';
import { GlitchPass } from 'three/addons/postprocessing/GlitchPass.js';
import { SkyLayer } from './SkyLayer.js';
import { Controls } from './Controls.js';

class App {
    constructor() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000000);

        this.camera = new THREE.PerspectiveCamera(
            75,
            window.innerWidth / window.innerHeight,
            0.1,
            4000
        );

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        document.body.appendChild(this.renderer.domElement);

        this.clock = new THREE.Clock();
        this.layers = [];
        this.isHuge = false;
        this.glitchIntensity = 1.0;

        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        this.sounds = {};

        this.composer = null;
        this.bloomPass = null;
        this.filmPass = null;
        this.glitchPass = null;

        this.init();
        this.setupEventListeners();
        this.animate();
    }

    async init() {
        // Create multiple layers for deep tunnel effect
        const layerConfigs = [
            { tiles: 18, radius: 10,  intensity: 1.4, hueShift: 0.0,  parallax: 1.4, layerId: 0, spinSpeed: 1.6 },
            { tiles: 16, radius: 25,  intensity: 1.2, hueShift: 0.5,  parallax: 1.1, layerId: 1, spinSpeed: -0.9 },
            { tiles: 14, radius: 60,  intensity: 1.0, hueShift: 1.2,  parallax: 0.9, layerId: 2, spinSpeed: 0.5 },
            { tiles: 10, radius: 140, intensity: 0.9, hueShift: 2.0,  parallax: 0.7, layerId: 3, spinSpeed: -0.25 }
        ];

        layerConfigs.forEach((cfg) => {
            const layer = new SkyLayer(cfg);
            layer.spinSpeed = cfg.spinSpeed;
            layer.mesh.rotation.y = 0.0;
            this.scene.add(layer.mesh);
            this.layers.push(layer);
        });

        this.controls = new Controls(this.camera, this.renderer.domElement);

        // Start extremely far away from the center and look toward it
        this.camera.position.set(0, 0, 600);
        this.camera.lookAt(0, 0, 0);

        window.addEventListener('resize', () => this.onResize());

        this.initPostProcessing();

        // Load audio after visuals are ready
        this.loadAudio();
    }

    initPostProcessing() {
        const size = new THREE.Vector2(window.innerWidth, window.innerHeight);
        this.composer = new EffectComposer(this.renderer);

        const renderPass = new RenderPass(this.scene, this.camera);
        this.composer.addPass(renderPass);

        this.bloomPass = new UnrealBloomPass(
            size,
            1.6, // strength
            0.8, // radius
            0.2  // threshold
        );
        this.composer.addPass(this.bloomPass);

        this.filmPass = new FilmPass(
            0.55, // noise intensity
            0.9,  // scanline intensity
            2048, // scanline count
            false // grayscale
        );
        this.filmPass.renderToScreen = false;
        this.composer.addPass(this.filmPass);

        this.glitchPass = new GlitchPass();
        this.glitchPass.goWild = false;
        this.composer.addPass(this.glitchPass);
    }

    async loadAudio() {
        const load = async (url) => {
            const res = await fetch(url);
            const arrayBuffer = await res.arrayBuffer();
            return await this.audioCtx.decodeAudioData(arrayBuffer);
        };

        try {
            this.sounds.ambient = await load('background_ambient.mp3');
            this.sounds.glitch = await load('glitch_switch.mp3');

            // Loop ambient
            const source = this.audioCtx.createBufferSource();
            source.buffer = this.sounds.ambient;
            source.loop = true;
            source.connect(this.audioCtx.destination);
            source.start(0);
        } catch (e) {
            console.warn("Audio failed to load or autoplay blocked", e);
        }
    }

    playSound(name) {
        if (!this.sounds[name]) return;
        if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
        const source = this.audioCtx.createBufferSource();
        source.buffer = this.sounds[name];
        source.connect(this.audioCtx.destination);
        source.start(0);
    }

    setupEventListeners() {
        window.addEventListener('keydown', (e) => {
            const key = e.key.toLowerCase();

            if (key === 'f') {
                // Stackable glitch bursts
                this.glitchIntensity = Math.min(this.glitchIntensity + 0.9, 6.0);
                this.playSound('glitch');
                // Let the decay happen smoothly in animate()
            }

            if (key === 'm') {
                this.toggleHuge();
            }

            if (key === 'z') {
                this.controls.reset();
            }
        });

        // Touch interaction to enable audio
        window.addEventListener(
            'touchstart',
            () => {
                if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
            },
            { once: true }
        );
    }

    toggleHuge() {
        this.isHuge = !this.isHuge;
        this.playSound('glitch');

        const targetScale = this.isHuge ? 16 : 1;
        this.layers.forEach((layer) => {
            layer.mesh.scale.setScalar(targetScale);
        });

        const fps = Math.round(1 / Math.max(this.clock.getDelta(), 0.0001));
        const hudEl = document.getElementById('hud');
        if (hudEl) {
            hudEl.textContent = `Mode: ${this.isHuge ? 'HUGE' : 'Rainbow'} | FPS: ${fps}`;
        }
    }

    onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        if (this.composer) {
            this.composer.setSize(window.innerWidth, window.innerHeight);
        }
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        const delta = this.clock.getDelta();
        const elapsed = this.clock.getElapsedTime();

        if (this.controls) {
            this.controls.update(delta);
        }

        // Smoothly decay glitch intensity back to 1
        if (this.glitchIntensity > 1.0) {
            this.glitchIntensity = THREE.MathUtils.lerp(
                this.glitchIntensity,
                1.0,
                0.9 * delta
            );
        }

        // Scene spin and wobble for full tunnel spin sensation
        const baseSpin = 0.6;
        const spinBoost = 1.0 + (this.glitchIntensity - 1.0) * 1.8;
        const sceneSpin = baseSpin * spinBoost;

        this.scene.rotation.y += delta * sceneSpin;
        this.scene.rotation.x = Math.sin(elapsed * 0.5) * 0.4 * spinBoost;
        this.scene.rotation.z = Math.cos(elapsed * 0.4) * 0.3 * spinBoost;

        // Slight camera FOV breathing synced to glitch
        const baseFov = 75;
        const fovBreath = 5 * Math.sin(elapsed * 2.0) * this.glitchIntensity * 0.3;
        this.camera.fov = baseFov + fovBreath;
        this.camera.updateProjectionMatrix();

        // Update and spin layers with extra modulation
        this.layers.forEach((layer, i) => {
            layer.update(elapsed, this.glitchIntensity);

            const spin = (layer.spinSpeed !== undefined)
                ? layer.spinSpeed
                : (0.3 + 0.12 * i);

            const spinWave = 1.0 + Math.sin(elapsed * (3.0 + i)) * 0.3;
            layer.mesh.rotation.y += delta * spin * spinWave * spinBoost;

            // Layer radial breathing offset for more depth separation
            const radialPulse = 1.0 + 0.08 * Math.sin(elapsed * (1.5 + i) + i);
            layer.mesh.scale.setScalar(radialPulse * (this.isHuge ? 16 : 1));
        });

        // Post-processing parameters driven by glitch intensity
        if (this.bloomPass) {
            // Keep bloom strong but prevent total white-out during heavy glitch
            this.bloomPass.strength = 1.0 + (this.glitchIntensity - 1.0) * 0.6;
            this.bloomPass.radius = 0.75 + (this.glitchIntensity - 1.0) * 0.3;
            this.bloomPass.threshold = 0.22;
        }

        if (
            this.filmPass &&
            this.filmPass.uniforms &&
            this.filmPass.uniforms['nIntensity'] &&
            this.filmPass.uniforms['sIntensity']
        ) {
            this.filmPass.uniforms['nIntensity'].value =
                0.4 + (this.glitchIntensity - 1.0) * 0.6;
            this.filmPass.uniforms['sIntensity'].value =
                0.7 + (this.glitchIntensity - 1.0) * 0.4;
        }

        if (this.glitchPass) {
            // Ramp up glitch pass to "go wild" when strongly glitched
            this.glitchPass.goWild = this.glitchIntensity > 2.2;
        }

        if (this.composer) {
            this.composer.render();
        } else {
            this.renderer.render(this.scene, this.camera);
        }

        // UI Update
        const fps = Math.round(1 / Math.max(delta, 0.0001));
        const hudEl = document.getElementById('hud');
        if (hudEl) {
            hudEl.textContent = `Mode: ${this.isHuge ? 'HUGE' : 'Rainbow'} | FPS: ${fps}`;
        }
    }
}

new App();