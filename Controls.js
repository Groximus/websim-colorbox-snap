import * as THREE from 'three';
import nipplejs from 'nipplejs';

export class Controls {
    constructor(camera, domElement) {
        this.camera = camera;
        this.domElement = domElement;
        
        this.moveState = {
            forward: 0,
            backward: 0,
            left: 0,
            right: 0,
            up: 0,
            down: 0
        };

        this.lookSpeed = 0.002;
        this.moveSpeed = 15.0;
        this.euler = new THREE.Euler(0, 0, 0, 'YXZ');

        this.initMouse();
        this.initKeyboard();
        this.initMobile();
    }

    initMouse() {
        this.domElement.addEventListener('click', () => {
            this.domElement.requestPointerLock();
        });

        document.addEventListener('mousemove', (event) => {
            if (document.pointerLockElement === this.domElement) {
                const movementX = event.movementX || 0;
                const movementY = event.movementY || 0;

                this.euler.setFromQuaternion(this.camera.quaternion);
                this.euler.y -= movementX * this.lookSpeed;
                this.euler.x -= movementY * this.lookSpeed;
                this.euler.x = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, this.euler.x));
                this.camera.quaternion.setFromEuler(this.euler);
            }
        });
    }

    initKeyboard() {
        const onKeyDown = (event) => {
            switch (event.code) {
                case 'KeyW': this.moveState.forward = 1; break;
                case 'KeyS': this.moveState.backward = 1; break;
                case 'KeyA': this.moveState.left = 1; break;
                case 'KeyD': this.moveState.right = 1; break;
                case 'KeyE': this.moveState.up = 1; break;
                case 'KeyQ': this.moveState.down = 1; break;
            }
        };

        const onKeyUp = (event) => {
            switch (event.code) {
                case 'KeyW': this.moveState.forward = 0; break;
                case 'KeyS': this.moveState.backward = 0; break;
                case 'KeyA': this.moveState.left = 0; break;
                case 'KeyD': this.moveState.right = 0; break;
                case 'KeyE': this.moveState.up = 0; break;
                case 'KeyQ': this.moveState.down = 0; break;
            }
        };

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
    }

    initMobile() {
        const container = document.getElementById('joystick-container');
        if (!container) return;

        this.manager = nipplejs.create({
            zone: container,
            mode: 'static',
            position: { left: '60px', bottom: '60px' },
            color: 'white',
            size: 100
        });

        this.manager.on('move', (evt, data) => {
            const forward = data.vector.y;
            const turn = data.vector.x;

            this.moveState.forward = forward > 0 ? forward : 0;
            this.moveState.backward = forward < 0 ? -forward : 0;
            
            // On mobile, we use the joystick for movement and swipe for looking
            // But if there's only one joystick, let's map X to strafe
            this.moveState.right = turn > 0 ? turn : 0;
            this.moveState.left = turn < 0 ? -turn : 0;
        });

        this.manager.on('end', () => {
            this.moveState.forward = 0;
            this.moveState.backward = 0;
            this.moveState.left = 0;
            this.moveState.right = 0;
        });

        // Touch looking for mobile
        let lastTouchX = 0;
        let lastTouchY = 0;
        this.domElement.addEventListener('touchstart', (e) => {
            lastTouchX = e.touches[0].pageX;
            lastTouchY = e.touches[0].pageY;
        });

        this.domElement.addEventListener('touchmove', (e) => {
            const touchX = e.touches[0].pageX;
            const touchY = e.touches[0].pageY;
            const movementX = touchX - lastTouchX;
            const movementY = touchY - lastTouchY;

            this.euler.setFromQuaternion(this.camera.quaternion);
            this.euler.y -= movementX * this.lookSpeed;
            this.euler.x -= movementY * this.lookSpeed;
            this.euler.x = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, this.euler.x));
            this.camera.quaternion.setFromEuler(this.euler);

            lastTouchX = touchX;
            lastTouchY = touchY;
        });
    }

    reset() {
        this.camera.position.set(0, 0, 0);
        this.camera.quaternion.set(0, 0, 0, 1);
        this.euler.set(0, 0, 0);
    }

    update(delta) {
        const actualSpeed = this.moveSpeed * delta;
        
        const direction = new THREE.Vector3();
        direction.z = Number(this.moveState.backward) - Number(this.moveState.forward);
        direction.x = Number(this.moveState.left) - Number(this.moveState.right);
        direction.y = Number(this.moveState.down) - Number(this.moveState.up);
        direction.normalize();

        if (this.moveState.forward || this.moveState.backward || this.moveState.left || this.moveState.right || this.moveState.up || this.moveState.down) {
            const camRot = new THREE.Quaternion().copy(this.camera.quaternion);
            const moveVec = new THREE.Vector3(
                this.moveState.right - this.moveState.left,
                this.moveState.up - this.moveState.down,
                this.moveState.backward - this.moveState.forward
            );
            moveVec.applyQuaternion(camRot);
            this.camera.position.addScaledVector(moveVec, actualSpeed);
        }
    }
}