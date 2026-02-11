import * as THREE from 'three';
import { SkyLayer } from './SkyLayer.js';
import { Controls } from './Controls.js';

class App {
    constructor() {
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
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
        
        this.init();
        this.setupEventListeners();
        this.animate();
    }

    async init() {
        // Create Layers
        // Layer 1: Inner
        const layer1 = new SkyLayer({
            tiles: 16,
            radius: 10,
            intensity: 1.0,
            hueShift: 0.0
        });
        // give this layer a spin speed (radians/sec)
        layer1.spinSpeed = 0.9;
        layer1.mesh.rotation.y = 0.0;
        this.scene.add(layer1.mesh);
        this.layers.push(layer1);

        // Layer 2: Outer
        const layer2 = new SkyLayer({
            tiles: 14,
            radius: 40,
            intensity: 0.8,
            hueShift: 0.9
        });
        // slower outer spin for parallax feel
        layer2.spinSpeed = 0.25;
        layer2.mesh.rotation.y = 0.0;
        this.scene.add(layer2.mesh);
        this.layers.push(layer2);

        this.controls = new Controls(this.camera, this.renderer.domElement);
        
        this.loadAudio();
        
        window.addEventListener('resize', () => this.onResize());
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
            if (e.key.toLowerCase() === 'f') {
                this.glitchIntensity = Math.min(this.glitchIntensity + 0.3, 4.0);
                this.playSound('glitch');
                setTimeout(() => this.glitchIntensity = 1.0, 500);
            }
            if (e.key.toLowerCase() === 'm') {
                this.toggleHuge();
            }
            if (e.key.toLowerCase() === 'z') {
                this.controls.reset();
            }
        });

        // Touch interaction to enable audio
        window.addEventListener('touchstart', () => {
            if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
        }, { once: true });
    }

    toggleHuge() {
        this.isHuge = !this.isHuge;
        this.playSound('glitch');
        this.layers.forEach((layer, i) => {
            const baseRadius = i === 0 ? 10 : 40;
            const targetRadius = this.isHuge ? baseRadius * 12 : baseRadius;
            // Animate scale/radius
            layer.mesh.scale.setScalar(this.isHuge ? 12 : 1);
        });
        
        document.getElementById('hud').textContent = `Mode: ${this.isHuge ? 'HUGE' : 'Rainbow'} | FPS: ${Math.round(1/this.clock.getDelta())}`;
    }

    onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        const delta = this.clock.getDelta();
        const elapsed = this.clock.getElapsedTime();

        this.controls.update(delta);

        // Rotate the entire scene slowly so everything "spins"
        // speed scales with glitchIntensity for frantic spins when glitched
        const sceneSpin = 0.2 * this.glitchIntensity;
        this.scene.rotation.y += delta * sceneSpin;

        // Update and individually spin layers for layered parallax rotation
        this.layers.forEach((layer, i) => {
            layer.update(elapsed, this.glitchIntensity);
            // default fallback spinSpeed if not set
            const spin = (layer.spinSpeed !== undefined) ? layer.spinSpeed : (0.2 + 0.1 * i);
            layer.mesh.rotation.y += delta * spin * this.glitchIntensity;
        });

        this.renderer.render(this.scene, this.camera);
        
        // UI Update
        if (Math.floor(elapsed * 10) % 10 === 0) {
            const fps = Math.round(1 / delta);
            document.getElementById('hud').textContent = `Mode: ${this.isHuge ? 'HUGE' : 'Rainbow'} | FPS: ${fps}`;
        }
    }
}

new App();