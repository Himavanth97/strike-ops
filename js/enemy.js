/* ==========================================================================
   DUTYCALL: WEB OPS - AUTONOMOUS DRONE AI & ENEMY PROJECTS
   ========================================================================== */

import * as THREE from 'three';
import { synth } from './synth.js';

export class EnemyDrone {
  constructor(scene, playerCamera, spawnPos, waveNumber = 1) {
    this.scene = scene;
    this.playerCamera = playerCamera;
    
    // Core parameters
    this.health = 100;
    this.maxHealth = 100;
    this.isDead = false;
    
    // AI Parameters
    // Speed increases dynamically with waves
    this.speed = 3.5 + Math.min(4.0, waveNumber * 0.4);
    this.fireRateCooldown = 2200 - Math.min(1000, waveNumber * 100); // Shoots faster in higher waves
    this.lastFireTime = performance.now() + Math.random() * 2000; // Offset first shot
    this.attackRange = 30; // Range at which it stops to fire
    
    // 3D Visual Group
    this.mesh = new THREE.Group();
    this.mesh.position.copy(spawnPos);
    this.mesh.position.y = 1.8; // Floating hover height
    
    // Hover details
    this.hoverOffset = Math.random() * Math.PI * 2;
    this.hoverHeight = 1.8;
    this.hoverRange = 0.45;
    
    // Components (Hitbox references)
    this.coreMesh = null;
    this.eyeMesh = null;
    this.leftWing = null;
    this.rightWing = null;
    
    // Floating Health Bar
    this.healthBar = null;
    this.healthBarFill = null;

    this._buildDroneMesh();
    this._buildHealthBar();
    
    this.scene.add(this.mesh);
  }

  _buildDroneMesh() {
    // 1. Drone Central Core Body (Carbon texture look)
    const coreGeom = new THREE.SphereGeometry(0.5, 12, 12);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x1d2430,
      roughness: 0.5,
      metalness: 0.7
    });
    this.coreMesh = new THREE.Mesh(coreGeom, coreMat);
    this.coreMesh.castShadow = true;
    this.coreMesh.receiveShadow = true;
    this.mesh.add(this.coreMesh);

    // 2. Neon Red Sensor Eye (The CRITICAL Headshot Hitbox!)
    const eyeGeom = new THREE.CylinderGeometry(0.18, 0.18, 0.1, 10);
    const eyeMat = new THREE.MeshBasicMaterial({
      color: 0xff3344
    });
    this.eyeMesh = new THREE.Mesh(eyeGeom, eyeMat);
    this.eyeMesh.rotation.x = Math.PI / 2;
    this.eyeMesh.position.set(0, 0, -0.42); // Facing forward
    this.mesh.add(this.eyeMesh);

    // 3. Right & Left Side Hover Wings
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.8
    });
    const wingGeom = new THREE.BoxGeometry(0.7, 0.05, 0.15);
    
    this.leftWing = new THREE.Mesh(wingGeom, wingMat);
    this.leftWing.position.set(-0.7, 0.1, 0);
    this.mesh.add(this.leftWing);

    this.rightWing = new THREE.Mesh(wingGeom, wingMat);
    this.rightWing.position.set(0.7, 0.1, 0);
    this.mesh.add(this.rightWing);

    // Small glowing wingtips
    const tipGeom = new THREE.BoxGeometry(0.08, 0.08, 0.16);
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xff3344 });
    
    const tipL = new THREE.Mesh(tipGeom, tipMat);
    tipL.position.set(-1.0, 0.1, 0);
    this.mesh.add(tipL);

    const tipR = tipL.clone();
    tipR.position.set(1.0, 0.1, 0);
    this.mesh.add(tipR);

    // 4. Glowing bottom thruster jet
    const thrustGeom = new THREE.ConeGeometry(0.15, 0.3, 8);
    const thrustMat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      transparent: true,
      opacity: 0.7
    });
    const thrustMesh = new THREE.Mesh(thrustGeom, thrustMat);
    thrustMesh.position.set(0, -0.6, 0);
    thrustMesh.rotation.x = Math.PI;
    this.mesh.add(thrustMesh);
  }

  // Visual floating health bar above the drone
  _buildHealthBar() {
    this.healthBar = new THREE.Group();
    this.healthBar.position.set(0, 1.0, 0); // Position above drone core
    
    // Background bar (black border)
    const bgGeom = new THREE.PlaneGeometry(0.8, 0.08);
    const bgMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      side: THREE.DoubleSide
    });
    const bgMesh = new THREE.Mesh(bgGeom, bgMat);
    this.healthBar.add(bgMesh);

    // Green fill bar
    const fillGeom = new THREE.PlaneGeometry(0.76, 0.05);
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0x00ff66,
      side: THREE.DoubleSide
    });
    this.healthBarFill = new THREE.Mesh(fillGeom, fillMat);
    this.healthBarFill.position.set(0, 0, 0.005); // Offset forward slightly
    this.healthBar.add(this.healthBarFill);
    
    this.mesh.add(this.healthBar);
  }

  // Handle damage from player hits
  takeDamage(amount, hitComponent) {
    if (this.isDead) return { killed: false, damageDealt: 0, isHeadshot: false };
    
    // Check if player shot the Sensor Eye (Headshot hitbox!)
    const isHeadshot = hitComponent === this.eyeMesh;
    const finalDamage = isHeadshot ? Math.round(amount * 2.2) : amount;
    
    this.health = Math.max(0, this.health - finalDamage);
    
    // Update floating health bar scale
    const healthPercent = this.health / this.maxHealth;
    this.healthBarFill.scale.x = healthPercent;
    // Offset position to keep left anchor aligned
    this.healthBarFill.position.x = -0.38 * (1 - healthPercent);
    
    // Play satisfying sound feedback
    synth.playHitmarker(isHeadshot);

    if (this.health <= 0) {
      this.isDead = true;
      this.destroy();
      return { killed: true, damageDealt: finalDamage, isHeadshot };
    }

    return { killed: false, damageDealt: finalDamage, isHeadshot };
  }

  // Destroys the drone, plays explosion, returns true
  destroy() {
    synth.playExplosion();
    this.scene.remove(this.mesh);
  }

  // Core update cycle: moves the drone and shoots at the player
  update(delta, playerPos, activeProjectiles, time) {
    if (this.isDead) return;

    // 1. Point health bar to face player camera (Billboard effect)
    this.healthBar.lookAt(this.playerCamera.position);

    // 2. Slow hover bobbing motion
    const hoverY = this.hoverHeight + Math.sin(time + this.hoverOffset) * this.hoverRange;
    this.mesh.position.y += (hoverY - this.mesh.position.y) * 4 * delta;

    // Rotate wings for active visual feel
    this.leftWing.rotation.z += 5 * delta;
    this.rightWing.rotation.z -= 5 * delta;

    // 3. Move drone towards player
    const toPlayer = new THREE.Vector3().subVectors(playerPos, this.mesh.position);
    
    // Keep drones at eye-level height in calculations
    toPlayer.y = 0;
    
    const distance = toPlayer.length();
    toPlayer.normalize();

    // Drone faces player
    const angleToPlayer = Math.atan2(toPlayer.x, toPlayer.z);
    this.mesh.rotation.y += (angleToPlayer - this.mesh.rotation.y) * 6 * delta;

    // Path finding details: moves towards player unless in comfortable shooting range
    if (distance > 10) {
      this.mesh.position.addScaledVector(toPlayer, this.speed * delta);
    } else if (distance < 5) {
      // Back pedal slightly if player gets too close
      this.mesh.position.addScaledVector(toPlayer, -this.speed * 0.5 * delta);
    }

    // 4. Active fire controls
    const now = performance.now();
    if (distance < this.attackRange && now - this.lastFireTime > this.fireRateCooldown) {
      this.lastFireTime = now;
      this._fireDroneLaser(activeProjectiles);
    }
  }

  _fireDroneLaser(activeProjectiles) {
    // Spawns a red orb projectile moving toward the player's screen center
    const targetDir = new THREE.Vector3().copy(this.playerCamera.position);
    
    // Inject a bit of vertical offset to aim at body center
    targetDir.y -= 0.5;
    
    const startPos = new THREE.Vector3().copy(this.mesh.position);
    startPos.y -= 0.2; // Spawns below eye sensor
    
    const direction = new THREE.Vector3().subVectors(targetDir, startPos).normalize();
    
    const geom = new THREE.SphereGeometry(0.12, 6, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff3300
    });
    const ballMesh = new THREE.Mesh(geom, mat);
    ballMesh.position.copy(startPos);
    
    this.scene.add(ballMesh);
    
    // Register active projectile
    activeProjectiles.push({
      mesh: ballMesh,
      direction: direction,
      speed: 15.0, // Projectile travel velocity
      damage: 15,
      lifetime: 5.0, // Max travel time seconds
      birth: performance.now()
    });

    synth.playDroneFire();
  }
}
export class ProjectileSystem {
  constructor(scene) {
    this.scene = scene;
    this.projectiles = [];
  }

  add(proj) {
    this.projectiles.push(proj);
  }

  update(delta, playerPos, playerVitals, onPlayerHit) {
    const now = performance.now();
    
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      
      // Move projectile mesh
      proj.mesh.position.addScaledVector(proj.direction, proj.speed * delta);
      
      // 1. Check distance boundary collision to player
      const distToPlayer = proj.mesh.position.distanceTo(playerPos);
      if (distToPlayer < 0.9) {
        // Impact player!
        this.scene.remove(proj.mesh);
        this.projectiles.splice(i, 1);
        
        onPlayerHit(proj.damage);
        continue;
      }
      
      // 2. Remove if expired
      if ((now - proj.birth) / 1000 > proj.lifetime) {
        this.scene.remove(proj.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  clear() {
    for (const proj of this.projectiles) {
      this.scene.remove(proj.mesh);
    }
    this.projectiles = [];
  }
}
