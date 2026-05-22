/* ==========================================================================
   DUTYCALL: WEB OPS - PROCEDURAL 3D WEAPONS & LOADOUTS
   ========================================================================== */

import * as THREE from 'three';
import { synth } from './synth.js';

export const WEAPON_PRESETS = {
  assault: {
    name: 'M4 CARBINE',
    class: 'ASSAULT RIFLE',
    clipSize: 30,
    maxReserve: 120,
    damage: 22,
    headshotMultiplier: 2.2,
    fireInterval: 120, // Milliseconds (500 RPM)
    recoilAmount: 0.035,
    recoilPitch: 0.05,
    reloadDuration: 1500, // Milliseconds
    range: 120,
    color: 0x00ffff,
    adsFov: 45
  },
  smg: {
    name: 'MP5 SPECTRE',
    class: 'SUBMACHINE GUN',
    clipSize: 40,
    maxReserve: 160,
    damage: 14,
    headshotMultiplier: 1.8,
    fireInterval: 75,  // Milliseconds (800 RPM)
    recoilAmount: 0.02,
    recoilPitch: 0.03,
    reloadDuration: 1200,
    range: 50,
    color: 0xff9900,
    adsFov: 50
  },
  sniper: {
    name: 'APEX .50 CAL',
    class: 'SNIPER RIFLE',
    clipSize: 5,
    maxReserve: 15,
    damage: 105,
    headshotMultiplier: 3.0,
    fireInterval: 1400, // Slow bolt action reload between shots
    recoilAmount: 0.16,
    recoilPitch: 0.22,
    reloadDuration: 2500,
    range: 350,
    color: 0xff0055,
    adsFov: 15 // Deep zoom!
  },
  laser: {
    name: 'PHASER X-1',
    class: 'DIRECT ENERGY LASER',
    clipSize: 100, // Used as thermal capacitor percentage
    maxReserve: 0,
    damage: 6, // Rapid ticking damage
    headshotMultiplier: 1.5,
    fireInterval: 50, // 20 hits per second
    recoilAmount: 0,
    recoilPitch: 0,
    reloadDuration: 3000, // Cooling down time when overheated
    range: 80,
    color: 0x00ff55,
    adsFov: 55
  }
};

export class WeaponSystem {
  constructor(camera, scene) {
    this.camera = camera;
    this.scene = scene;
    
    // Weapon States
    this.currentType = 'assault';
    this.stats = { ...WEAPON_PRESETS[this.currentType] };
    
    this.ammoClip = this.stats.clipSize;
    this.ammoReserve = this.stats.maxReserve;
    
    // Laser state
    this.laserHeat = 0;
    this.isOverheated = false;

    // Operational flags
    this.isReloading = false;
    this.isAds = false;
    this.lastFireTime = 0;
    
    // 3D Visual Mesh Nodes
    this.gunGroup = new THREE.Group();
    this.camera.add(this.gunGroup);
    
    // Procedural weapon meshes
    this.muzzleFlash = null;
    this.laserBeam = null;
    
    // Physical Spring Physics (for recoil & bobbing)
    this.targetPos = new THREE.Vector3(0.3, -0.32, -0.55); // Hipfire coordinates
    this.currentPos = new THREE.Vector3().copy(this.targetPos);
    
    this.targetRot = new THREE.Euler(0, 0, 0);
    this.currentRot = new THREE.Euler(0, 0, 0);
    
    this.bobTimer = 0;

    this.build3DWeapon();
  }

  // Set selected weapon type
  setWeaponType(type) {
    this.currentType = type;
    this.stats = { ...WEAPON_PRESETS[type] };
    
    if (type === 'laser') {
      this.laserHeat = 0;
      this.isOverheated = false;
    } else {
      this.ammoClip = this.stats.clipSize;
      this.ammoReserve = this.stats.maxReserve;
    }
    
    this.isReloading = false;
    this.isAds = false;
    
    this.build3DWeapon();
  }

  // Construct Procedural 3D Weapon Meshes
  build3DWeapon() {
    // Clear previous children
    while (this.gunGroup.children.length > 0) {
      this.gunGroup.remove(this.gunGroup.children[0]);
    }
    
    // Create base weapon styling
    const weaponColor = this.stats.color;
    
    // Primary Metal Material
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x181d24,
      roughness: 0.4,
      metalness: 0.8
    });
    
    // Futuristic glowing parts material
    const glowMat = new THREE.MeshBasicMaterial({
      color: weaponColor
    });

    // 1. Receiver / Body block
    const bodyGeom = new THREE.BoxGeometry(0.06, 0.08, 0.35);
    const bodyMesh = new THREE.Mesh(bodyGeom, metalMat);
    bodyMesh.position.set(0, 0, -0.1);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.gunGroup.add(bodyMesh);

    // 2. Handguard / Stock (M4 / Sniper specific details)
    if (this.currentType === 'assault' || this.currentType === 'sniper') {
      // Rear buttstock
      const stockGeom = new THREE.BoxGeometry(0.04, 0.06, 0.2);
      const stockMesh = new THREE.Mesh(stockGeom, metalMat);
      stockMesh.position.set(0, -0.02, 0.15);
      this.gunGroup.add(stockMesh);
    }
    
    // Grip
    const gripGeom = new THREE.BoxGeometry(0.04, 0.1, 0.05);
    const gripMesh = new THREE.Mesh(gripGeom, metalMat);
    gripMesh.position.set(0, -0.09, 0.02);
    gripMesh.rotation.x = -0.3; // Angled grip
    this.gunGroup.add(gripMesh);

    // 3. Barrel & Handguard
    let barrelLength = 0.3;
    let barrelRad = 0.015;
    
    if (this.currentType === 'smg') {
      barrelLength = 0.15;
      barrelRad = 0.012;
    } else if (this.currentType === 'sniper') {
      barrelLength = 0.65;
      barrelRad = 0.02;
    } else if (this.currentType === 'laser') {
      barrelLength = 0.4;
      barrelRad = 0.025;
    }

    const barrelGeom = new THREE.CylinderGeometry(barrelRad, barrelRad, barrelLength, 8);
    const barrelMesh = new THREE.Mesh(barrelGeom, metalMat);
    barrelMesh.rotation.x = Math.PI / 2;
    barrelMesh.position.set(0, 0.01, -0.15 - (barrelLength / 2));
    this.gunGroup.add(barrelMesh);

    // 4. Magazine configuration
    if (this.currentType !== 'laser') {
      let magHeight = 0.15;
      let magWidth = 0.035;
      let magDepth = 0.07;
      let angle = 0.15;
      
      if (this.currentType === 'sniper') {
        magHeight = 0.08;
        magWidth = 0.035;
        magDepth = 0.09;
        angle = 0;
      }
      
      const magGeom = new THREE.BoxGeometry(magWidth, magHeight, magDepth);
      const magMesh = new THREE.Mesh(magGeom, metalMat);
      magMesh.position.set(0, -0.1, -0.1);
      magMesh.rotation.x = angle;
      this.gunGroup.add(magMesh);
    }

    // 5. Optics / Sights
    if (this.currentType === 'sniper') {
      // Big sniper scope cylinder
      const scopeOuter = new THREE.CylinderGeometry(0.028, 0.028, 0.28, 12);
      const scopeMesh = new THREE.Mesh(scopeOuter, metalMat);
      scopeMesh.rotation.x = Math.PI / 2;
      scopeMesh.position.set(0, 0.07, -0.1);
      this.gunGroup.add(scopeMesh);

      // Mounts
      const mountGeom = new THREE.BoxGeometry(0.015, 0.03, 0.02);
      const mount1 = new THREE.Mesh(mountGeom, metalMat);
      mount1.position.set(0, 0.04, -0.02);
      const mount2 = mount1.clone();
      mount2.position.set(0, 0.04, -0.18);
      this.gunGroup.add(mount1);
      this.gunGroup.add(mount2);

      // Neon reticle lens
      const lensGeom = new THREE.CircleGeometry(0.026, 12);
      const lensMesh = new THREE.Mesh(lensGeom, glowMat);
      lensMesh.position.set(0, 0.07, 0.04);
      this.gunGroup.add(lensMesh);
    } else {
      // Simple iron sights
      const sightRear = new THREE.BoxGeometry(0.01, 0.015, 0.01);
      const sightMeshR = new THREE.Mesh(sightRear, metalMat);
      sightMeshR.position.set(0, 0.05, 0.05);
      this.gunGroup.add(sightMeshR);

      const sightFront = new THREE.BoxGeometry(0.005, 0.02, 0.01);
      const sightMeshF = new THREE.Mesh(sightFront, glowMat);
      sightMeshF.position.set(0, 0.052, -0.1 - (barrelLength));
      this.gunGroup.add(sightMeshF);
    }

    // 6. Glowing design elements (futuristic energy vents)
    const ventGeom = new THREE.BoxGeometry(0.062, 0.03, 0.15);
    const ventMesh = new THREE.Mesh(ventGeom, glowMat);
    ventMesh.position.set(0, 0.005, -0.08);
    this.gunGroup.add(ventMesh);

    // 7. Muzzle Flash (glowing particle)
    const flashGeom = new THREE.CylinderGeometry(0.001, 0.08, 0.15, 8);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffaa00,
      transparent: true,
      opacity: 0
    });
    this.muzzleFlash = new THREE.Mesh(flashGeom, flashMat);
    this.muzzleFlash.rotation.x = Math.PI / 2;
    this.muzzleFlash.position.set(0, 0.01, -0.18 - barrelLength);
    this.gunGroup.add(this.muzzleFlash);
  }

  // Aim Down Sights (ADS) toggles
  setAds(active) {
    this.isAds = active;
    
    // Hipfire vs ADS offsets
    if (active) {
      // Centered on camera center line
      this.targetPos.set(0, -0.21, -0.45);
    } else {
      // Shifted right / down
      this.targetPos.set(0.3, -0.32, -0.55);
    }
  }

  // Firing action
  fire(onHitCallback) {
    if (this.isReloading) return false;
    
    const now = performance.now();
    if (now - this.lastFireTime < this.stats.fireInterval) return false;

    // Laser Overheat check
    if (this.currentType === 'laser') {
      if (this.isOverheated) return false;
      
      this.laserHeat = Math.min(100, this.laserHeat + 5.5); // Add thermal heat
      if (this.laserHeat >= 100) {
        this.isOverheated = true;
        this.isReloading = true; // Simulating cooling lockout
        synth.playAnnouncer("Weapon Overheated. Cooling core.");
        setTimeout(() => this.coolComplete(), this.stats.reloadDuration);
      }
    } else {
      // Standard Ammo clip reduction
      if (this.ammoClip <= 0) {
        this.reload();
        return false;
      }
      this.ammoClip--;
    }

    this.lastFireTime = now;

    // Synthesize procedural gunshot sound!
    synth.playGunshot(this.currentType);
    
    // Recoil springs displacement
    this.currentPos.z += this.stats.recoilAmount; // Kickback backwards
    this.currentRot.x += this.stats.recoilPitch;   // Muzzle climb upward

    // Trigger visual muzzle flash
    this._triggerMuzzleFlash();

    // Fire Raycast / Hitscan projectile
    onHitCallback();
    
    return true;
  }

  _triggerMuzzleFlash() {
    if (!this.muzzleFlash) return;
    
    this.muzzleFlash.material.opacity = 0.9;
    
    // Random rotation for muzzle flash variety
    this.muzzleFlash.rotation.z = Math.random() * Math.PI;
    
    setTimeout(() => {
      if (this.muzzleFlash) this.muzzleFlash.material.opacity = 0;
    }, 40);
  }

  // Fills laser laser-beam mesh temporarily in 3D
  renderLaserBeam(startVec, endVec) {
    if (this.laserBeam) this.scene.remove(this.laserBeam);
    
    const distance = startVec.distanceTo(endVec);
    const geom = new THREE.CylinderGeometry(0.02, 0.02, distance, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00ff55,
      transparent: true,
      opacity: 0.75
    });
    
    this.laserBeam = new THREE.Mesh(geom, mat);
    
    // Align cylinder from weapon tip to impact coordinates
    const position = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
    this.laserBeam.position.copy(position);
    this.laserBeam.lookAt(endVec);
    this.laserBeam.rotateX(Math.PI / 2);
    
    this.scene.add(this.laserBeam);
    
    setTimeout(() => {
      if (this.laserBeam) {
        this.scene.remove(this.laserBeam);
        this.laserBeam = null;
      }
    }, 50);
  }

  // Reload action
  reload() {
    if (this.isReloading || this.currentType === 'laser') return;
    if (this.ammoReserve <= 0 && this.ammoClip > 0) return; // Keep firing last rounds
    if (this.ammoClip === this.stats.clipSize) return;      // Clip already full
    
    this.isReloading = true;
    synth.playReload();

    // Reload rotational animation: swing gun downwards around Z and lower position
    this.targetPos.set(0.18, -0.65, -0.55);
    this.targetRot.z = -0.9;

    setTimeout(() => this.reloadComplete(), this.stats.reloadDuration);
  }

  reloadComplete() {
    if (!this.isReloading) return;
    
    const needed = this.stats.clipSize - this.ammoClip;
    const transfer = Math.min(needed, this.ammoReserve);
    
    this.ammoClip += transfer;
    this.ammoReserve -= transfer;
    
    this.isReloading = false;
    
    // Reset positioning
    this.setAds(this.isAds);
    this.targetRot.z = 0;
  }

  coolComplete() {
    this.laserHeat = 0;
    this.isOverheated = false;
    this.isReloading = false;
    
    this.setAds(this.isAds);
    this.targetRot.z = 0;
  }

  // Add ammunition from drops
  addAmmo(amount) {
    if (this.currentType === 'laser') return;
    this.ammoReserve = Math.min(this.stats.maxReserve * 1.5, this.ammoReserve + amount);
    synth.playPickup('ammo');
  }

  // Core update loop: handles recoil physics, ADS lerping, and weapon bobbing
  update(delta, playerVelocity, isMoving, isGrounded) {
    const now = performance.now();

    // 1. Slowly cool down Laser Core if not firing
    if (this.currentType === 'laser' && !this.isOverheated) {
      if (now - this.lastFireTime > 300) {
        this.laserHeat = Math.max(0, this.laserHeat - 25 * delta); // Cools 25% per sec
      }
    }

    // 2. Procedural ADS & Recoil Spring Interpolations
    const lerpSpeed = this.isAds ? 16 : 10;
    
    // Smoothly slide current gun coordinates toward target positions
    this.currentPos.x += (this.targetPos.x - this.currentPos.x) * lerpSpeed * delta;
    this.currentPos.y += (this.targetPos.y - this.currentPos.y) * lerpSpeed * delta;
    this.currentPos.z += (this.targetPos.z - this.currentPos.z) * lerpSpeed * delta;
    
    // Recover recoil rotational pitch
    this.currentRot.x += (this.targetRot.x - this.currentRot.x) * 8 * delta;
    this.currentRot.z += (this.targetRot.z - this.currentRot.z) * 8 * delta;

    // 3. Movement weapon bobbing (only if on ground & moving)
    let bobX = 0;
    let bobY = 0;
    
    if (isMoving && isGrounded && !this.isReloading) {
      const speed = Math.sqrt(playerVelocity.x * playerVelocity.x + playerVelocity.z * playerVelocity.z);
      
      const bobFreq = this.isAds ? 4.5 : 8.5;
      const bobAmpX = this.isAds ? 0.004 : 0.022;
      const bobAmpY = this.isAds ? 0.002 : 0.014;
      
      this.bobTimer += delta * speed * bobFreq;
      
      bobX = Math.sin(this.bobTimer) * bobAmpX;
      bobY = Math.abs(Math.sin(this.bobTimer)) * bobAmpY;
    } else {
      this.bobTimer = 0;
    }

    // Assign final position & rotations to the 3D visual gun container group
    this.gunGroup.position.set(
      this.currentPos.x + bobX,
      this.currentPos.y + bobY,
      this.currentPos.z
    );
    
    this.gunGroup.rotation.set(
      this.currentRot.x,
      this.currentRot.y,
      this.currentRot.z
    );
  }
}
