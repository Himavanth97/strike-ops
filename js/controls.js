/* ==========================================================================
   DUTYCALL: WEB OPS - FIRST-PERSON CONTROLS & PHYSICS
   ========================================================================== */

import { synth } from './synth.js';

export class FPSControls {
  constructor(camera, domElement, onLockChange) {
    this.camera = camera;
    this.domElement = domElement;
    this.onLockChange = onLockChange;
    
    // Rotation States
    this.camera.rotation.order = 'YXZ'; // Essential for first-person FPS rotation
    this.sensitivity = 1.5;
    this.invertY = false;
    this.isLocked = false;
    
    // Keyboard Input States
    this.keys = {
      KeyW: false,
      KeyA: false,
      KeyS: false,
      KeyD: false,
      ShiftLeft: false,
      Space: false
    };

    // Physics Parameters
    this.position = this.camera.position;
    this.position.set(0, 1.6, 0); // Player eye-level height
    this.velocity = { x: 0, y: 0, z: 0 };
    this.isGrounded = true;
    
    // Player Stats
    this.eyeHeight = 1.6;
    this.moveSpeed = 7.0;       // Base walking speed
    this.sprintMultiplier = 1.5; // Running modifier
    this.adsMultiplier = 0.55;    // Aim Down Sights speed slowdown
    this.gravity = 25.0;         // Custom gravity force
    this.jumpForce = 8.5;        // Force applied on jump
    
    // Collision Boundaries
    this.mapRadius = 45; // Circular outer wall boundary
    this.obstacles = []; // Registered objects to collide with ( { x, z, radius } or { minX, maxX, minZ, maxZ } )

    // Audio Timer
    this.nextFootstepTime = 0;
    
    // Event hooks
    this.onReloadPress = null;
    this.onScorestreakPress = null;
    this.onAdsToggle = null; // Right click Ads state hook

    this._bindEvents();
  }

  _bindEvents() {
    // Mouse Rotation
    document.addEventListener('mousemove', (e) => this._onMouseMove(e));
    
    // Mouse Clicks for firing / ADS
    document.addEventListener('mousedown', (e) => this._onMouseDown(e));
    document.addEventListener('mouseup', (e) => this._onMouseUp(e));
    // Disable right click context menu in game area
    document.addEventListener('contextmenu', (e) => {
      if (this.isLocked) e.preventDefault();
    });

    // Keyboard controls
    document.addEventListener('keydown', (e) => this._onKeyDown(e));
    document.addEventListener('keyup', (e) => this._onKeyUp(e));

    // Pointer Lock Listener
    document.addEventListener('pointerlockchange', () => this._onPointerLockChange());
    document.addEventListener('pointerlockerror', (err) => {
      console.error('Pointer Lock Error: ', err);
    });
  }

  // Request lock
  lock() {
    this.domElement.requestPointerLock();
  }

  // Unlock mouse
  unlock() {
    document.exitPointerLock();
  }

  _onPointerLockChange() {
    this.isLocked = document.pointerLockElement === this.domElement;
    if (this.onLockChange) {
      this.onLockChange(this.isLocked);
    }
  }

  _onMouseMove(e) {
    if (!this.isLocked) return;

    const movementX = e.movementX || 0;
    const movementY = e.movementY || 0;

    // Apply sensitivity (scaled logically)
    const factor = 0.0012 * this.sensitivity;
    
    this.camera.rotation.y -= movementX * factor;
    
    const pitchChange = movementY * factor * (this.invertY ? -1 : 1);
    this.camera.rotation.x -= pitchChange;

    // Clamp vertical rotation (pitch) to prevent flipping (approx 85 degrees)
    const maxPitch = Math.PI / 2 - 0.08;
    this.camera.rotation.x = Math.max(-maxPitch, Math.min(maxPitch, this.camera.rotation.x));
  }

  _onMouseDown(e) {
    if (!this.isLocked) return;
    
    // Right Click for Aim Down Sights (ADS)
    if (e.button === 2) {
      if (this.onAdsToggle) this.onAdsToggle(true);
    }
  }

  _onMouseUp(e) {
    if (!this.isLocked) return;
    
    if (e.button === 2) {
      if (this.onAdsToggle) this.onAdsToggle(false);
    }
  }

  _onKeyDown(e) {
    if (!this.isLocked) return;

    // WASD Movement
    if (e.code in this.keys) {
      this.keys[e.code] = true;
    }

    // Sprint
    if (e.code === 'ShiftLeft') {
      this.keys.ShiftLeft = true;
    }

    // Jump
    if (e.code === 'Space') {
      if (this.isGrounded) {
        this.velocity.y = this.jumpForce;
        this.isGrounded = false;
        synth.playFootstep(); // Heavy liftoff sound
      }
    }

    // Reload
    if (e.code === 'KeyR') {
      if (this.onReloadPress) this.onReloadPress();
    }

    // Scorestreak activation (1, 2, 3)
    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
      const streakId = parseInt(e.key);
      if (this.onScorestreakPress) this.onScorestreakPress(streakId);
    }
  }

  _onKeyUp(e) {
    if (e.code in this.keys) {
      this.keys[e.code] = false;
    }
    if (e.code === 'ShiftLeft') {
      this.keys.ShiftLeft = false;
    }
  }

  // Register an obstacle for collision detection
  // Can be a circle: { type: 'circle', x, z, radius }
  // Or an AABB box: { type: 'box', minX, maxX, minZ, maxZ }
  registerObstacle(obstacle) {
    this.obstacles.push(obstacle);
  }

  clearObstacles() {
    this.obstacles = [];
  }

  // Main Physics Update (runs every frame)
  update(delta, isAdsActive = false) {
    if (!this.isLocked) return;

    // 1. Apply Gravity
    this.velocity.y -= this.gravity * delta;
    
    // 2. Handle WASD Movement Directions
    const direction = { x: 0, z: 0 };
    
    if (this.keys.KeyW) direction.z -= 1;
    if (this.keys.KeyS) direction.z += 1;
    if (this.keys.KeyA) direction.x -= 1;
    if (this.keys.KeyD) direction.x += 1;

    // Normalize direction to prevent faster diagonal movement
    const len = Math.sqrt(direction.x * direction.x + direction.z * direction.z);
    if (len > 0) {
      direction.x /= len;
      direction.z /= len;
    }

    // Calculate movement speeds based on Sprint and ADS parameters
    let currentSpeed = this.moveSpeed;
    if (isAdsActive) {
      currentSpeed *= this.adsMultiplier;
    } else if (this.keys.ShiftLeft && this.keys.KeyW && !this.keys.KeyS) {
      currentSpeed *= this.sprintMultiplier; // Only sprint forward
    }

    // Get camera orientation forward/right vectors projected on XZ plane
    const forwardX = Math.sin(this.camera.rotation.y);
    const forwardZ = Math.cos(this.camera.rotation.y);
    
    const moveX = (direction.x * forwardZ - direction.z * forwardX) * currentSpeed;
    const moveZ = (direction.x * -forwardX - direction.z * forwardZ) * currentSpeed;

    // Apply friction / interpolation to horizontal velocities
    const lerpFactor = 10 * delta;
    this.velocity.x += (moveX - this.velocity.x) * Math.min(1, lerpFactor);
    this.velocity.z += (moveZ - this.velocity.z) * Math.min(1, lerpFactor);

    // 3. Move Player & Check Collisions
    const nextX = this.position.x + this.velocity.x * delta;
    const nextZ = this.position.z + this.velocity.z * delta;
    
    const collResult = this._checkObstacleCollisions(nextX, nextZ, 0.6); // 0.6 player thickness radius
    
    this.position.x = collResult.x;
    this.position.z = collResult.z;

    // Vertical physics
    this.position.y += this.velocity.y * delta;
    
    // Floor boundary
    if (this.position.y <= this.eyeHeight) {
      this.position.y = this.eyeHeight;
      this.velocity.y = 0;
      this.isGrounded = true;
    }

    // Circular arena border boundary
    const distFromCenter = Math.sqrt(this.position.x * this.position.x + this.position.z * this.position.z);
    if (distFromCenter > this.mapRadius - 1.0) {
      const angle = Math.atan2(this.position.z, this.position.x);
      this.position.x = Math.cos(angle) * (this.mapRadius - 1.0);
      this.position.z = Math.sin(angle) * (this.mapRadius - 1.0);
      
      // Cancel velocity facing outward
      this.velocity.x = 0;
      this.velocity.z = 0;
    }

    // 4. Procedural Footstep Synth Triggers
    this._handleFootstepSounds(delta, currentSpeed);
  }

  _checkObstacleCollisions(x, z, radius) {
    let finalX = x;
    let finalZ = z;

    for (const obs of this.obstacles) {
      if (obs.type === 'circle') {
        const dx = finalX - obs.x;
        const dz = finalZ - obs.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        const minDist = radius + obs.radius;
        
        if (dist < minDist) {
          // Push player away from obstacle along collision normal
          const pushAngle = Math.atan2(dz, dx);
          finalX = obs.x + Math.cos(pushAngle) * minDist;
          finalZ = obs.z + Math.sin(pushAngle) * minDist;
        }
      } else if (obs.type === 'box') {
        // Simple AABB vs player Circle collision
        const closestX = Math.max(obs.minX, Math.min(finalX, obs.maxX));
        const closestZ = Math.max(obs.minZ, Math.min(finalZ, obs.maxZ));
        
        const dx = finalX - closestX;
        const dz = finalZ - closestZ;
        const dist = Math.sqrt(dx * dx + dz * dz);
        
        if (dist < radius) {
          if (dist === 0) {
            // Player is exactly in box, nudge them out
            finalX += radius;
          } else {
            // Push player out along collision normal
            finalX = closestX + (dx / dist) * radius;
            finalZ = closestZ + (dz / dist) * radius;
          }
        }
      }
    }

    return { x: finalX, z: finalZ };
  }

  _handleFootstepSounds(delta, currentSpeed) {
    const isMoving = Math.abs(this.velocity.x) > 0.5 || Math.abs(this.velocity.z) > 0.5;
    
    if (this.isGrounded && isMoving) {
      const now = performance.now();
      if (now > this.nextFootstepTime) {
        synth.playFootstep();
        
        // Footstep timing intervals based on sprint state
        const baseInterval = this.keys.ShiftLeft && this.keys.KeyW ? 280 : 420;
        this.nextFootstepTime = now + baseInterval;
      }
    }
  }
}
