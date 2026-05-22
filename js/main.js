/* ==========================================================================
   DUTYCALL: WEB OPS - MAIN GAME SYSTEM
   ========================================================================== */

import * as THREE from 'three';
import { FPSControls } from './controls.js';
import { WeaponSystem } from './weapon.js';
import { EnemyDrone, ProjectileSystem } from './enemy.js';
import { UIManager } from './ui.js';
import { synth } from './synth.js';

export class GameEngine {
  constructor() {
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    
    // Core Game States
    this.isPlaying = false;
    this.isPaused = false;
    this.currentWave = 1;
    this.score = 0;
    this.killsCount = 0;
    this.killsStreak = 0;
    this.matchTime = 180; // 3 minutes total
    this.timerInterval = null;

    // Player Vitals
    this.health = 100;
    this.shield = 100;
    this.lastHitTime = 0; // Tracks shield regeneration

    // Sub-Systems
    this.ui = new UIManager();
    this.controls = null;
    this.weapons = null;
    this.projectileSystem = null;
    
    // Game entities arrays
    this.enemies = [];
    this.powerups = [];
    this.particles = [];
    
    // Map geometry lists for Minimap radar
    this.radarObstacles = [];

    // Active Scorestreaks
    this.activeStreaks = {
      uav: false,
      airstrike: false,
      nuke: false
    };
    
    // Nuke countdown parameters
    this.nukeCountdownActive = false;
    this.nukeTimeRemaining = 10.0;
    
    // Delta Clock
    this.clock = new THREE.Clock();

    this._setupEngine();
    this._buildArena();
    this._bindUiHooks();
    
    // Show main lobby initially
    this.ui.showScreen('lobby-menu');
    
    // Resize support
    window.addEventListener('resize', () => this._onWindowResize());
    
    // Start animation loop
    this._animate();
  }

  _setupEngine() {
    // 1. Initialize Canvas and Renderer
    const canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      powerPreference: "high-performance"
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // 2. Scene & Camera Setup
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x06090e, 0.015);
    
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.scene.add(this.camera);

    // 3. Initialize Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
    this.scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xd9ebff, 0.85);
    sunLight.position.set(20, 40, 20);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 150;
    
    const d = 50;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    this.scene.add(sunLight);

    // Subtle blue point lights to emphasize sci-fi setting
    const glowLight1 = new THREE.PointLight(0x00ffff, 0.8, 25);
    glowLight1.position.set(0, 4, 0);
    this.scene.add(glowLight1);

    // 4. Sub-Systems Instantiation
    this.controls = new FPSControls(this.camera, canvas, (locked) => this._onLockChange(locked));
    this.weapons = new WeaponSystem(this.camera, this.scene);
    this.projectileSystem = new ProjectileSystem(this.scene);
  }

  _bindUiHooks() {
    // Menu deploy clicked
    this.ui.onDeployClick = () => {
      this.ui.showScreen('game-hud');
      this.controls.lock(); // Lock mouse aiming Reticle
      this.startNewMatch();
    };

    // Pause Resume
    this.ui.onResumeClick = () => {
      this.controls.lock();
    };

    // Restart Play Loop
    this.ui.onRestartClick = () => {
      this.ui.showScreen('game-hud');
      this.controls.lock();
      this.startNewMatch();
    };

    // Quit Play Loop
    this.ui.onLobbyReturnClick = () => {
      this.isPlaying = false;
      this._stopTimer();
      this.projectileSystem.clear();
      this._clearAllEntities();
      this.ui.showScreen('lobby-menu');
    };

    // Bind Controls sensitivity and volume from UI states
    this.controls.sensitivity = this.ui.mouseSensitivity;
    
    // Bind Controls actions
    this.controls.onReloadPress = () => this.weapons.reload();
    this.controls.onAdsToggle = (active) => {
      this.weapons.setAds(active);
      const scopeOverlay = document.getElementById('sniper-scope-overlay');
      
      if (this.weapons.currentType === 'sniper') {
        if (active) {
          scopeOverlay.style.display = 'flex';
          this.camera.fov = this.weapons.stats.adsFov;
        } else {
          scopeOverlay.style.display = 'none';
          this.camera.fov = 70;
        }
        this.camera.updateProjectionMatrix();
      } else {
        scopeOverlay.style.display = 'none';
        this.camera.fov = active ? this.weapons.stats.adsFov : 70;
        this.camera.updateProjectionMatrix();
      }
    };
    
    // Scorestreak keypress checks
    this.controls.onScorestreakPress = (num) => this._activateScorestreak(num);
  }

  _onLockChange(locked) {
    if (locked) {
      this.ui.showScreen('game-hud');
      document.getElementById('click-lock-prompt').classList.add('hidden');
      this.isPaused = false;
    } else {
      if (this.isPlaying && !this.isDead) {
        // Show pause quick-menu if user un-locked reticle manually
        this.ui.showScreen('pause-menu');
        this.isPaused = true;
      }
    }
  }

  // Generate tactical military arena environment
  _buildArena() {
    this.controls.clearObstacles();
    this.radarObstacles = [];

    // 1. Grid Cyber Floor Plane
    const floorGeom = new THREE.PlaneGeometry(100, 100);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0a101a,
      roughness: 0.8,
      metalness: 0.4
    });
    const floorMesh = new THREE.Mesh(floorGeom, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    this.scene.add(floorMesh);

    // Glowing cyan floor grid lines
    const grid = new THREE.GridHelper(100, 50, 0x00ffff, 0x002244);
    grid.position.y = 0.01;
    this.scene.add(grid);

    // 2. Circular Outer Arena walls
    const wallHeight = 4.0;
    const wallGeom = new THREE.CylinderGeometry(45, 45, wallHeight, 32, 1, true);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x111c2c,
      roughness: 0.9,
      metalness: 0.1,
      side: THREE.DoubleSide
    });
    const wallMesh = new THREE.Mesh(wallGeom, wallMat);
    wallMesh.position.y = wallHeight / 2;
    this.scene.add(wallMesh);

    // 3. Procedural Columns (Structural Blast Obstacles)
    const columns = [
      { x: -15, z: -15, radius: 1.5, height: 6 },
      { x: 15, z: -15, radius: 1.5, height: 6 },
      { x: -15, z: 15, radius: 1.5, height: 6 },
      { x: 15, z: 15, radius: 1.5, height: 6 },
      { x: 0, z: -25, radius: 2.0, height: 8 }
    ];

    columns.forEach(col => {
      const geom = new THREE.CylinderGeometry(col.radius, col.radius, col.height, 12);
      const mat = new THREE.MeshStandardMaterial({ color: 0x1b2c40, roughness: 0.6, metalness: 0.6 });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(col.x, col.height / 2, col.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      
      // Register column into physics boundaries
      this.controls.registerObstacle({ type: 'circle', x: col.x, z: col.z, radius: col.radius });
      // Map wall markers for radar UI
      this.radarObstacles.push({ type: 'circle', x: col.x, z: col.z, radius: col.radius });
    });

    // 4. Tactical Cargo Crates (Box Obstacles)
    const crates = [
      { minX: -5, maxX: -2, minZ: 5, maxZ: 8 },
      { minX: 6, maxX: 9, minZ: 3, maxZ: 6 },
      { minX: -10, maxX: -7, minZ: -5, maxZ: -2 },
      { minX: 8, maxX: 11, minZ: -12, maxZ: -9 }
    ];

    crates.forEach(cr => {
      const w = cr.maxX - cr.minX;
      const d = cr.maxZ - cr.minZ;
      const h = 2.2;
      
      const geom = new THREE.BoxGeometry(w, h, d);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x101f30,
        roughness: 0.7,
        metalness: 0.5
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set((cr.minX + cr.maxX) / 2, h / 2, (cr.minZ + cr.maxZ) / 2);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      // Register crate boundary walls
      this.controls.registerObstacle({ type: 'box', minX: cr.minX, maxX: cr.maxX, minZ: cr.minZ, maxZ: cr.maxZ });
      this.radarObstacles.push({ type: 'box', minX: cr.minX, maxX: cr.maxX, minZ: cr.minZ, maxZ: cr.maxZ });
    });
  }

  // Clean play space
  _clearAllEntities() {
    this.enemies.forEach(e => this.scene.remove(e.mesh));
    this.enemies = [];

    this.powerups.forEach(p => this.scene.remove(p.mesh));
    this.powerups = [];

    this.particles.forEach(p => this.scene.remove(p.mesh));
    this.particles = [];
  }

  startNewMatch() {
    this.isPlaying = true;
    this.isPaused = false;
    
    // Core parameters reset
    this.currentWave = 1;
    this.score = 0;
    this.killsCount = 0;
    this.killsStreak = 0;
    this.matchTime = 180;
    this.health = 100;
    this.shield = 100;
    this.isDead = false;

    // Reset UAV/Announcements
    this.activeStreaks = { uav: false, airstrike: false, nuke: false };
    this.nukeCountdownActive = false;
    this.ui.hideNukeCountdown();
    document.getElementById('nuke-overlay').classList.remove('active');

    this._clearAllEntities();
    this.projectileSystem.clear();

    // Re-build active weapon loadout
    this.weapons.setWeaponType(this.ui.selectedWeaponType);

    // Reset player position coordinates
    this.controls.position.set(0, 1.6, 5); // Center stage
    this.controls.velocity.x = 0;
    this.controls.velocity.z = 0;

    // Sync HUD displays
    this.ui.updateVitals(this.health, this.shield);
    this._syncWeaponAmmoHud();
    this.ui.updateMatchInfo(this.score, this.currentWave, this.matchTime);
    this.ui.updateKillstreaks(this.killsStreak, this.activeStreaks);

    // Trigger floating medkits / ammo boxes
    this._spawnPowerups();

    // Trigger AI spawnwave
    this._spawnEnemyWave();

    // Voice announcement
    synth.playAnnouncer("Tactical Operation authorized. All operators deploy.");
    this.ui.showAnnouncerBanner("MISSION STARTED");

    this._startTimer();
  }

  _spawnPowerups() {
    // Spawns 2 Medkits and 2 Ammo drops at static coordinates
    const locations = [
      { x: -12, z: 0, type: 'health', color: 0x00ff66 },
      { x: 12, z: 0, type: 'health', color: 0x00ff66 },
      { x: 0, z: -12, type: 'ammo', color: 0xffaa00 },
      { x: 0, z: 12, type: 'ammo', color: 0xffaa00 }
    ];

    locations.forEach(loc => {
      this._createPowerupDrop(loc.x, loc.z, loc.type);
    });
  }

  _createPowerupDrop(x, z, type) {
    const group = new THREE.Group();
    group.position.set(x, 0.6, z); // Hover slightly above grid floor

    let mesh;
    if (type === 'health') {
      // Floating green cross mesh
      const mat = new THREE.MeshBasicMaterial({ color: 0x00ff66 });
      const barH = new THREE.BoxGeometry(0.5, 0.15, 0.15);
      const barV = new THREE.BoxGeometry(0.15, 0.5, 0.15);
      
      group.add(new THREE.Mesh(barH, mat));
      group.add(new THREE.Mesh(barV, mat));
    } else {
      // Floating ammo box
      const geom = new THREE.BoxGeometry(0.4, 0.3, 0.4);
      const mat = new THREE.MeshStandardMaterial({ color: 0xffaa00, roughness: 0.5, metalness: 0.6 });
      mesh = new THREE.Mesh(geom, mat);
      group.add(mesh);
    }

    // Gentle pulsing neon light
    const light = new THREE.PointLight(type === 'health' ? 0x00ff66 : 0xffaa00, 0.8, 4);
    light.position.set(0, 0.2, 0);
    group.add(light);

    this.scene.add(group);
    
    this.powerups.push({
      mesh: group,
      type: type,
      x: x,
      z: z
    });
  }

  _spawnEnemyWave() {
    // Drone count scales up with waves
    const droneCount = 2 + this.currentWave;
    
    synth.playAnnouncer(`Hostile sensor drones inbound. Wave ${this.currentWave}.`);
    this.ui.showAnnouncerBanner(`WAVE ${this.currentWave}`);

    for (let i = 0; i < droneCount; i++) {
      // Spawn on outer perimeter circle (between 25m and 40m out)
      const angle = Math.random() * Math.PI * 2;
      const radius = 25 + Math.random() * 15;
      
      const spawnX = Math.cos(angle) * radius;
      const spawnZ = Math.sin(angle) * radius;
      
      const drone = new EnemyDrone(
        this.scene,
        this.camera,
        new THREE.Vector3(spawnX, 1.8, spawnZ),
        this.currentWave
      );
      this.enemies.push(drone);
    }
  }

  _startTimer() {
    this._stopTimer();
    this.timerInterval = setInterval(() => {
      if (this.isPaused || !this.isPlaying || this.isDead) return;
      
      this.matchTime--;
      this.ui.updateMatchInfo(this.score, this.currentWave, this.matchTime);
      
      if (this.matchTime <= 0) {
        this._stopTimer();
        this._triggerDefeat("TIME LIMIT EXPIRED");
      }
    }, 1000);
  }

  _stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  // Triggers UAV, airstrike, or Nuke
  _activateScorestreak(slotId) {
    if (slotId === 1 && this.killsStreak >= 3 && !this.activeStreaks.uav) {
      // UAV Radar active
      this.activeStreaks.uav = true;
      this.ui.updateKillstreaks(this.killsStreak, this.activeStreaks);
      this.ui.showAnnouncerBanner("UAV ACTIVE");
      synth.playAnnouncer("UAV online. Scanning coordinates.");
      
      // Auto cancel after 20 seconds
      setTimeout(() => {
        this.activeStreaks.uav = false;
        this.ui.updateKillstreaks(this.killsStreak, this.activeStreaks);
        synth.playAnnouncer("UAV scanner offline.");
      }, 20000);
      
    } else if (slotId === 2 && this.killsStreak >= 5 && !this.activeStreaks.airstrike) {
      // Precision Airstrike authorized!
      this.activeStreaks.airstrike = true;
      this.ui.updateKillstreaks(this.killsStreak, this.activeStreaks);
      
      // Cast ray to find targeted ground location
      this._launchPrecisionAirstrike();
      
    } else if (slotId === 3 && this.killsStreak >= 10 && !this.activeStreaks.nuke) {
      // Tactical Nuke Countdown starts!
      this.activeStreaks.nuke = true;
      this.ui.updateKillstreaks(this.killsStreak, this.activeStreaks);
      
      this.nukeCountdownActive = true;
      this.nukeTimeRemaining = 10.0;
      
      synth.playAnnouncer("Warning: Tactical Nuke countdown initiated. Secure perimeter.");
      synth.playNukeSiren();
    }
  }

  _launchPrecisionAirstrike() {
    // Spawns air rockets hitting coordinates in front of players camera ray
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    
    // Find intersection with Floor
    const intersects = raycaster.intersectObjects(this.scene.children, true);
    let targetPoint = new THREE.Vector3(0, 0, -15).applyMatrix4(this.camera.matrixWorld); // Default in front
    
    const floorHit = intersects.find(i => i.point && Math.abs(i.point.y) < 0.2);
    if (floorHit) {
      targetPoint.copy(floorHit.point);
    }
    
    synth.playAnnouncer("Precision air strike inbound.");
    this.ui.showAnnouncerBanner("AIRSTRIKE AUTHORIZED");

    // Spawn red laser warning ring on targeted ground coordinates
    const targetGeom = new THREE.RingGeometry(0.1, 4.0, 16);
    const targetMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, side: THREE.DoubleSide });
    const targetRing = new THREE.Mesh(targetGeom, targetMat);
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.position.copy(targetPoint);
    targetRing.position.y = 0.05;
    this.scene.add(targetRing);

    // Rain rockets after 1.8 seconds!
    setTimeout(() => {
      this.scene.remove(targetRing);
      
      // Colossal blast explosion!
      synth.playExplosion();
      this._spawnFirestormParticles(targetPoint);
      
      // Destroy any active enemies caught within blast radius (12 meters)
      for (const enemy of this.enemies) {
        if (enemy.isDead) continue;
        const dist = enemy.mesh.position.distanceTo(targetPoint);
        if (dist < 12) {
          enemy.takeDamage(200, enemy.coreMesh); // Vaporizes core
          this._registerKill(enemy, "AIRSTRIKE");
        }
      }
    }, 1800);
  }

  _spawnFirestormParticles(pos) {
    // Spawns 40 expanding glowing fire cubes flying upward
    for (let i = 0; i < 40; i++) {
      const geom = new THREE.BoxGeometry(0.4, 0.4, 0.4);
      const mat = new THREE.MeshBasicMaterial({
        color: Math.random() > 0.5 ? 0xffaa00 : 0xff3300,
        transparent: true,
        opacity: 0.9
      });
      const mesh = new THREE.Mesh(geom, mat);
      
      // Random coordinates inside blast circle
      const angle = Math.random() * Math.PI * 2;
      const rad = Math.random() * 4;
      mesh.position.set(
        pos.x + Math.cos(angle) * rad,
        0.2,
        pos.z + Math.sin(angle) * rad
      );
      
      this.scene.add(mesh);
      
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          6 + Math.random() * 8, // Upward jet
          (Math.random() - 0.5) * 4
        ),
        decay: 1.2 + Math.random() * 0.8,
        birth: performance.now()
      });
    }
  }

  // Firing Raycast Hitscan weapon shooting action
  firePlayerWeapon() {
    const fired = this.weapons.fire(() => {
      // Raycast hit detection logic
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
      
      // Collect target objects
      const targetMeshes = [];
      const droneMap = new Map();
      
      for (const enemy of this.enemies) {
        if (enemy.isDead) continue;
        targetMeshes.push(enemy.coreMesh);
        targetMeshes.push(enemy.eyeMesh);
        
        droneMap.set(enemy.coreMesh.uuid, enemy);
        droneMap.set(enemy.eyeMesh.uuid, enemy);
      }
      
      // Include floor / structural pillars to block shots and draw spark impact effects
      const environmentMeshes = [];
      this.scene.children.forEach(c => {
        if (c !== this.camera && c.geometry && c !== this.weapons.gunGroup) {
          environmentMeshes.push(c);
        }
      });
      
      const allTargets = [...targetMeshes, ...environmentMeshes];
      const intersects = raycaster.intersectObjects(allTargets, true);
      
      // Find weapon muzzle location in world coordinates
      const muzzlePos = new THREE.Vector3(0.18, -0.15, -0.55).applyMatrix4(this.camera.matrixWorld);
      
      if (intersects.length > 0) {
        const hit = intersects[0];
        
        // Render glowing bullet tracer lines from gun tip to impact points
        this._spawnBulletTracer(muzzlePos, hit.point);
        
        // 1. Process Enemy drone damages
        const enemy = droneMap.get(hit.object.uuid);
        if (enemy) {
          const dmgResult = enemy.takeDamage(this.weapons.stats.damage, hit.object);
          
          // Flash dynamic hitmarkers on crosshairs!
          this.ui.triggerHitmarker(dmgResult.isHeadshot);
          
          // Spawn blood sprays red particle flashes
          this._spawnSplashParticles(hit.point, 0xff0055, 12);
          
          // Log active kill event
          if (dmgResult.killed) {
            this._registerKill(enemy, dmgResult.isHeadshot ? "HEADSHOT" : this.weapons.stats.name);
          }
        } else {
          // 2. Environment impact. Spawn concrete grey dust particle sparks
          this._spawnSplashParticles(hit.point, 0xd9ebff, 6, hit.face.normal);
        }
      } else {
        // Shooting off in skies: draw a long tracer line
        const endPos = new THREE.Vector3(0, 0, -this.weapons.stats.range).applyMatrix4(this.camera.matrixWorld);
        this._spawnBulletTracer(muzzlePos, endPos);
      }
    });

    if (fired) {
      this._syncWeaponAmmoHud();
    }
  }

  _spawnBulletTracer(start, end) {
    if (this.weapons.currentType === 'laser') {
      // Continuous Phaser Laser renders customized cylinders
      this.weapons.renderLaserBeam(start, end);
      return;
    }

    // Standard kinetic tracer lines
    const points = [start, end];
    const geom = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({
      color: this.weapons.currentType === 'sniper' ? 0xff0055 : 0xffcc33,
      transparent: true,
      opacity: 0.8
    });
    const line = new THREE.Line(geom, mat);
    
    this.scene.add(line);
    
    // Fade / remove tracer almost immediately
    setTimeout(() => {
      this.scene.remove(line);
    }, 45);
  }

  _spawnSplashParticles(pos, colorHex, count, normal = null) {
    for (let i = 0; i < count; i++) {
      const geom = new THREE.BoxGeometry(0.06, 0.06, 0.06);
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.8 });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.copy(pos);
      
      this.scene.add(mesh);
      
      // Calculate spray directions
      let vel;
      if (normal) {
        // Bounce particles back outward off walls
        vel = new THREE.Vector3().copy(normal).multiplyScalar(2 + Math.random() * 3);
        vel.x += (Math.random() - 0.5) * 2;
        vel.y += (Math.random() - 0.5) * 2;
        vel.z += (Math.random() - 0.5) * 2;
      } else {
        // Omnidirectional spray
        vel = new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4
        );
      }

      this.particles.push({
        mesh,
        velocity: vel,
        decay: 0.4 + Math.random() * 0.3,
        birth: performance.now()
      });
    }
  }

  _registerKill(enemy, method) {
    this.killsCount++;
    this.killsStreak++;
    
    // Add bonus scores based on kill method
    let points = 100;
    let message = "DRONE ELIMINATED";
    
    if (method === "HEADSHOT") {
      points = 150;
      message = "HEADSHOT ELIMINATION!";
    } else if (method === "AIRSTRIKE") {
      points = 50;
    }
    
    this.score += points;
    
    // Add feed logs
    this.ui.addKillfeed("OPERATOR", method, "DRONE_AI");
    this.ui.showAnnouncerBanner(`${message} +${points}`);
    
    // Sync HUD stats
    this.ui.updateMatchInfo(this.score, this.currentWave, this.matchTime);
    this.ui.updateKillstreaks(this.killsStreak, this.activeStreaks);

    // Random power-up crate drop chance (20%) at drone location
    if (Math.random() < 0.2) {
      const type = Math.random() > 0.5 ? 'health' : 'ammo';
      this._createPowerupDrop(enemy.mesh.position.x, enemy.mesh.position.z, type);
      this.ui.addKillfeed("SUPPLY DROP", "LOGISTICS", "SECURED");
    }

    // Check if Wave cleared
    const remainingEnemies = this.enemies.filter(e => !e.isDead).length;
    if (remainingEnemies === 0) {
      this.enemies = [];
      this.currentWave++;
      setTimeout(() => {
        if (this.isPlaying && !this.isDead) this._spawnEnemyWave();
      }, 2500);
    }
  }

  _syncWeaponAmmoHud() {
    this.ui.updateAmmo(
      this.weapons.ammoClip,
      this.weapons.ammoReserve,
      this.weapons.currentType,
      this.weapons.laserHeat
    );
    
    const nameEl = document.getElementById('hud-weapon-name');
    const typeEl = document.getElementById('hud-weapon-type');
    if (nameEl) nameEl.textContent = this.weapons.stats.name;
    if (typeEl) typeEl.textContent = this.weapons.stats.class;
  }

  // Handle damage from active projectiles
  damagePlayer(amount) {
    if (this.isDead || !this.isPlaying) return;
    
    this.lastHitTime = performance.now();
    
    // Apply damage to shield first
    if (this.shield > 0) {
      this.shield = Math.max(0, this.shield - amount);
    } else {
      this.health = Math.max(0, this.health - amount);
    }

    // Sync HUD
    this.ui.updateVitals(this.health, this.shield);
    
    // Flash blood red vignette
    this.ui.flashDamageScreen();

    // Low health announcers
    if (this.health < 30 && this.health > 0) {
      synth.playAnnouncer("Vitals critical. Find cover.");
    }

    if (this.health <= 0) {
      this._triggerDefeat("KILLED IN COMBAT");
    }
  }

  _triggerDefeat(reason) {
    this.isDead = true;
    this.isPlaying = false;
    this.controls.unlock();
    this._stopTimer();
    
    synth.playAnnouncer("Vitals terminated. Operation failed.");

    // Fill summary details
    document.getElementById('summary-wave-defeat').textContent = this.currentWave;
    document.getElementById('summary-kills-defeat').textContent = this.killsCount;
    document.getElementById('summary-score-defeat').textContent = this.score.toLocaleString();

    this.ui.showScreen('defeat-screen');
  }

  _triggerVictory() {
    this.isPlaying = false;
    this.controls.unlock();
    this._stopTimer();
    
    synth.playAnnouncer("Threat vaporized. Tactical victory secured.");

    // Fill summary details
    document.getElementById('summary-wave-victory').textContent = this.currentWave;
    document.getElementById('summary-kills-victory').textContent = this.killsCount;
    document.getElementById('summary-score-victory').textContent = this.score.toLocaleString();

    this.ui.showScreen('victory-screen');
  }

  // Tactical nuke routines execution
  _executeNukeDetonation() {
    this.nukeCountdownActive = false;
    this.ui.hideNukeCountdown();
    synth.stopNukeSiren();

    // Colossal screen whiteout animation
    const overlay = document.getElementById('nuke-overlay');
    overlay.classList.add('active');

    synth.playExplosion();

    // Spawn massive ash particle cloud
    this._spawnFirestormParticles(new THREE.Vector3(0,0,0));

    // Vaporize all enemies
    this.enemies.forEach(e => {
      if (!e.isDead) {
        e.destroy();
        this._registerKill(e, "NUKE");
      }
    });

    setTimeout(() => {
      overlay.classList.remove('active');
      this._triggerVictory();
    }, 1500);
  }

  _onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // Animation Loop Update runs 60-120fps
  _animate() {
    requestAnimationFrame(() => this._animate());

    const delta = this.clock.getDelta();
    const time = performance.now() / 1000;

    // A. ACTIVE GAMEPLAY LOOPS
    if (this.isPlaying && !this.isPaused) {
      
      // 1. Natural Vitals Recovery
      const now = performance.now();
      if (now - this.lastHitTime > 5000) {
        // Regenerate shield (15 units / sec)
        if (this.shield < 100) {
          this.shield = Math.min(100, this.shield + 15 * delta);
          this.ui.updateVitals(this.health, this.shield);
        } else if (this.health < 100) {
          // Regenerate health (10 units / sec) if shield fully recovered
          this.health = Math.min(100, this.health + 10 * delta);
          this.ui.updateVitals(this.health, this.shield);
        }
      }

      // Dynamic synth tension speed updates
      synth.updateTension(this.health, this.nukeCountdownActive);

      // 2. Recoil, ADS, and Weapon Update
      const isMoving = this.controls.keys.KeyW || this.controls.keys.KeyS || this.controls.keys.KeyA || this.controls.keys.KeyD;
      this.weapons.update(delta, this.controls.velocity, isMoving, this.controls.isGrounded);
      
      // Handle automatic weapons continuous spray
      if (this.controls.isLocked && document.activeElement !== document.getElementById('operator-initials-defeat') && document.activeElement !== document.getElementById('operator-initials-victory')) {
        // Mouse click checks
        const checkLeftMouseDown = () => {
          // Verify left mouse button state is down
          // For high-rate automatics, we check inside main loops!
        };
      }

      // 3. Process Player controls & gravity physics
      this.controls.update(delta, this.weapons.isAds);

      // 4. Update AI Drones
      this.enemies.forEach(enemy => {
        enemy.update(delta, this.controls.position, this.projectileSystem.projectiles, time);
      });

      // 5. Update Drone Projectiles
      this.projectileSystem.update(delta, this.controls.position, null, (dmg) => this.damagePlayer(dmg));

      // 6. Check powerups proximity collision to player
      for (let i = this.powerups.length - 1; i >= 0; i--) {
        const p = this.powerups[i];
        
        // Rotate powerup meshes
        p.mesh.rotation.y += 1.5 * delta;
        p.mesh.position.y = 0.6 + Math.sin(time * 3.0 + p.x) * 0.15; // Hovering wave

        const dist = this.controls.position.distanceTo(p.mesh.position);
        if (dist < 1.4) {
          // Collect!
          this.scene.remove(p.mesh);
          this.powerups.splice(i, 1);

          if (p.type === 'health') {
            this.health = Math.min(100, this.health + 45);
            this.shield = Math.min(100, this.shield + 20);
            this.ui.updateVitals(this.health, this.shield);
            synth.playPickup('health');
            this.ui.showAnnouncerBanner("MEDKIT SECURED +HEALTH");
          } else {
            // Ammo
            this.weapons.addAmmo(this.weapons.stats.clipSize * 2);
            this._syncWeaponAmmoHud();
            this.ui.showAnnouncerBanner("SUPPLY CRATE SECURED +AMMO");
          }
        }
      }

      // 7. Tactical Nuke Countdown Ticks
      if (this.nukeCountdownActive) {
        this.nukeTimeRemaining = Math.max(0, this.nukeTimeRemaining - delta);
        this.ui.showNukeCountdown(this.nukeTimeRemaining);
        
        if (this.nukeTimeRemaining <= 0) {
          this._executeNukeDetonation();
        }
      }

      // 8. Render HUD circular minimap radar
      const playerAngleY = this.camera.rotation.y;
      this.ui.drawMinimap(
        this.controls.position,
        playerAngleY,
        this.radarObstacles,
        this.enemies,
        this.activeStreaks.uav
      );
    }

    // B. UNIVERSAL UPDATES (Particles decay and render loops)
    // Particle physics decay update
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.mesh.position.addScaledVector(p.velocity, delta);
      
      // Decay opacity
      const age = (performance.now() - p.birth) / 1000;
      if (age > p.decay) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.mesh.material.opacity = 1 - (age / p.decay);
      }
    }

    // Sync laser phaser continuous fire holding checks
    if (this.isPlaying && !this.isPaused && this.controls.isLocked) {
      // Check click event triggers
      // Click listeners handle firing on click
    }

    this.renderer.render(this.scene, this.camera);
  }
}

// Instantiate engine when DOM is ready
window.addEventListener('DOMContentLoaded', () => {
  const game = new GameEngine();
  
  // Connect document click event to handle automatic rapid weapon firing
  let mousePressed = false;
  let continuousFireInterval = null;

  document.addEventListener('mousedown', (e) => {
    if (e.button === 0 && game.isPlaying && !game.isPaused && game.controls.isLocked) {
      mousePressed = true;
      
      const fireRoutine = () => {
        if (!mousePressed || !game.isPlaying || game.isPaused || !game.controls.isLocked) {
          clearInterval(continuousFireInterval);
          continuousFireInterval = null;
          return;
        }
        game.firePlayerWeapon();
      };
      
      // Fire instantly first
      fireRoutine();
      
      // Set interval for automatics (M4 / SMG / Laser)
      if (game.weapons.stats.fireInterval < 500) {
        if (continuousFireInterval) clearInterval(continuousFireInterval);
        continuousFireInterval = setInterval(fireRoutine, game.weapons.stats.fireInterval);
      }
    }
  });

  document.addEventListener('mouseup', (e) => {
    if (e.button === 0) {
      mousePressed = false;
      if (continuousFireInterval) {
        clearInterval(continuousFireInterval);
        continuousFireInterval = null;
      }
    }
  });
  
  // Show prompt overlay if user cancels reticle lock by escaping
  setInterval(() => {
    const prompt = document.getElementById('click-lock-prompt');
    if (prompt && game.isPlaying && !game.isPaused) {
      if (!game.controls.isLocked) {
        prompt.classList.remove('hidden');
      } else {
        prompt.classList.add('hidden');
      }
    }
  }, 100);

  // Hook Prompt deploy click to re-lock
  document.getElementById('click-lock-prompt').addEventListener('click', () => {
    if (game.isPlaying && !game.isPaused) {
      game.controls.lock();
    }
  });
});
