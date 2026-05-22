/* ==========================================================================
   DUTYCALL: WEB OPS - USER INTERFACE & STATE MANAGER
   ========================================================================== */

import { synth } from './synth.js';

export class UIManager {
  constructor() {
    // Current Active Loadout
    this.selectedWeaponType = 'assault';
    
    // Sens & Volume Defaults
    this.mouseSensitivity = 1.5;
    this.masterVolume = 75;
    this.musicEnabled = true;
    this.graphicsProfile = 'high';
    
    // UI Event hooks
    this.onDeployClick = null;
    this.onResumeClick = null;
    this.onRestartClick = null;
    this.onLobbyReturnClick = null;
    
    this.leaderboard = [];

    this._loadSettings();
    this._bindEvents();
    this._renderLeaderboard();
  }

  _loadSettings() {
    // Load persisted inputs from LocalStorage
    const savedSens = localStorage.getItem('strike_ops_sensitivity');
    if (savedSens) this.mouseSensitivity = parseFloat(savedSens);

    const savedVol = localStorage.getItem('strike_ops_volume');
    if (savedVol) this.masterVolume = parseInt(savedVol);

    const savedMusic = localStorage.getItem('strike_ops_music');
    if (savedMusic) this.musicEnabled = savedMusic === 'true';

    const savedWeapon = localStorage.getItem('strike_ops_weapon');
    if (savedWeapon) this.selectedWeaponType = savedWeapon;

    const savedLeaderboard = localStorage.getItem('strike_ops_leaderboard');
    if (savedLeaderboard) {
      this.leaderboard = JSON.parse(savedLeaderboard);
    } else {
      // Default placeholder leaderboard
      this.leaderboard = [
        { name: 'GHOST', kills: 38, score: 98400, accuracy: 74, date: '2026-05-18' },
        { name: 'SOAP', kills: 29, score: 71200, accuracy: 62, date: '2026-05-20' },
        { name: 'PRICE', kills: 22, score: 49800, accuracy: 80, date: '2026-05-21' },
        { name: 'ROACH', kills: 14, score: 28400, accuracy: 48, date: '2026-05-22' }
      ];
      this._saveLeaderboard();
    }

    // Apply values to HTML inputs
    this._syncDomInputs();
  }

  _syncDomInputs() {
    // Sliders & Toggles sync
    const sensSlider = document.getElementById('slider-sensitivity');
    const sensVal = document.getElementById('val-sensitivity');
    const quickSens = document.getElementById('quick-sensitivity');
    
    if (sensSlider && sensVal) {
      sensSlider.value = this.mouseSensitivity;
      sensVal.textContent = this.mouseSensitivity.toFixed(2);
      if (quickSens) quickSens.value = this.mouseSensitivity;
    }

    const volSlider = document.getElementById('slider-volume');
    const volVal = document.getElementById('val-volume');
    const quickVol = document.getElementById('quick-volume');
    
    if (volSlider && volVal) {
      volSlider.value = this.masterVolume;
      volVal.textContent = this.masterVolume + '%';
      if (quickVol) quickVol.value = this.masterVolume;
    }

    const musicToggle = document.getElementById('toggle-synth-music');
    if (musicToggle) {
      musicToggle.checked = this.musicEnabled;
    }

    // Apply to synth
    synth.setVolume(this.masterVolume);
    synth.setMusicEnabled(this.musicEnabled);

    // Sync selected weapon cards
    const cards = document.querySelectorAll('.weapon-card');
    cards.forEach(card => {
      if (card.getAttribute('data-weapon') === this.selectedWeaponType) {
        card.classList.add('selected');
      } else {
        card.classList.remove('selected');
      }
    });

    // Update active label text
    const label = document.getElementById('selected-weapon-name');
    if (label) {
      const names = {
        assault: 'M4 CARBINE (ASSAULT)',
        smg: 'MP5 SPECTRE (SMG)',
        sniper: 'APEX .50 CAL (SNIPER)',
        laser: 'PHASER X-1 (LASER)'
      };
      label.textContent = names[this.selectedWeaponType] || 'ASSAULT';
    }
  }

  _saveSettings() {
    localStorage.setItem('strike_ops_sensitivity', this.mouseSensitivity.toString());
    localStorage.setItem('strike_ops_volume', this.masterVolume.toString());
    localStorage.setItem('strike_ops_music', this.musicEnabled.toString());
    localStorage.setItem('strike_ops_weapon', this.selectedWeaponType);
  }

  _saveLeaderboard() {
    localStorage.setItem('strike_ops_leaderboard', JSON.stringify(this.leaderboard));
  }

  _bindEvents() {
    // 1. Lobby Sidebar Navigation Tabs
    const navButtons = document.querySelectorAll('.nav-btn');
    navButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        navButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        // Hide all panes
        const panes = document.querySelectorAll('.tab-pane');
        panes.forEach(p => p.classList.remove('active'));

        // Show matching pane
        const targetTab = btn.getAttribute('data-tab');
        const targetPane = document.getElementById(`tab-${targetTab}`);
        if (targetPane) targetPane.classList.add('active');

        // Satisfying selection click sound
        synth.playHitmarker(false);
      });
    });

    // 2. Weapon Locker Selection Cards
    const weaponCards = document.querySelectorAll('.weapon-card');
    weaponCards.forEach(card => {
      card.addEventListener('click', () => {
        weaponCards.forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');

        this.selectedWeaponType = card.getAttribute('data-weapon');
        this._saveSettings();
        
        // Sync lobby label text
        this._syncDomInputs();
        
        // Play reload clink on weapon choice!
        synth.playReload();
      });
    });

    // 3. Aim Sensitivity Sliders
    const sensSlider = document.getElementById('slider-sensitivity');
    const sensVal = document.getElementById('val-sensitivity');
    const quickSens = document.getElementById('quick-sensitivity');

    const updateSens = (val) => {
      this.mouseSensitivity = parseFloat(val);
      if (sensVal) sensVal.textContent = this.mouseSensitivity.toFixed(2);
      if (sensSlider) sensSlider.value = this.mouseSensitivity;
      if (quickSens) quickSens.value = this.mouseSensitivity;
      this._saveSettings();
    };

    if (sensSlider) {
      sensSlider.addEventListener('input', (e) => updateSens(e.target.value));
    }
    if (quickSens) {
      quickSens.addEventListener('input', (e) => updateSens(e.target.value));
    }

    // 4. Master Volume Sliders
    const volSlider = document.getElementById('slider-volume');
    const volVal = document.getElementById('val-volume');
    const quickVol = document.getElementById('quick-volume');

    const updateVolume = (val) => {
      this.masterVolume = parseInt(val);
      if (volVal) volVal.textContent = this.masterVolume + '%';
      if (volSlider) volSlider.value = this.masterVolume;
      if (quickVol) quickVol.value = this.masterVolume;
      
      synth.setVolume(this.masterVolume);
      this._saveSettings();
    };

    if (volSlider) {
      volSlider.addEventListener('input', (e) => updateVolume(e.target.value));
    }
    if (quickVol) {
      quickVol.addEventListener('input', (e) => updateVolume(e.target.value));
    }

    // 5. Music Toggle Switch
    const musicToggle = document.getElementById('toggle-synth-music');
    if (musicToggle) {
      musicToggle.addEventListener('change', (e) => {
        this.musicEnabled = e.target.checked;
        synth.setMusicEnabled(this.musicEnabled);
        this._saveSettings();
      });
    }

    // 6. Deploy Button
    const btnDeploy = document.getElementById('btn-deploy');
    if (btnDeploy) {
      btnDeploy.addEventListener('click', () => {
        // Force Audio Context start on human deploy click
        synth.init();
        if (this.onDeployClick) this.onDeployClick();
      });
    }

    // 7. Resume Button
    const btnResume = document.getElementById('btn-resume');
    if (btnResume) {
      btnResume.addEventListener('click', () => {
        if (this.onResumeClick) this.onResumeClick();
      });
    }

    // 8. Quit Button
    const btnQuit = document.getElementById('btn-quit');
    if (btnQuit) {
      btnQuit.addEventListener('click', () => {
        synth.stopNukeSiren();
        if (this.onLobbyReturnClick) this.onLobbyReturnClick();
      });
    }

    // 9. Defeat / Victory Restart & Lobby Buttons
    const btnRestartDefeat = document.getElementById('btn-restart-defeat');
    if (btnRestartDefeat) {
      btnRestartDefeat.addEventListener('click', () => {
        this._registerHighScore('defeat');
        if (this.onRestartClick) this.onRestartClick();
      });
    }
    const btnLobbyDefeat = document.getElementById('btn-lobby-defeat');
    if (btnLobbyDefeat) {
      btnLobbyDefeat.addEventListener('click', () => {
        this._registerHighScore('defeat');
        if (this.onLobbyReturnClick) this.onLobbyReturnClick();
      });
    }

    const btnRestartVictory = document.getElementById('btn-restart-victory');
    if (btnRestartVictory) {
      btnRestartVictory.addEventListener('click', () => {
        this._registerHighScore('victory');
        if (this.onRestartClick) this.onRestartClick();
      });
    }
    const btnLobbyVictory = document.getElementById('btn-lobby-victory');
    if (btnLobbyVictory) {
      btnLobbyVictory.addEventListener('click', () => {
        this._registerHighScore('victory');
        if (this.onLobbyReturnClick) this.onLobbyReturnClick();
      });
    }
  }

  // Registers player signature and updates leaderboards
  _registerHighScore(screenType) {
    const initialsInput = document.getElementById(`operator-initials-${screenType}`);
    const scoreVal = document.getElementById(`summary-score-${screenType}`);
    const killsVal = document.getElementById(`summary-kills-${screenType}`);
    
    if (!initialsInput || !scoreVal) return;
    
    const name = initialsInput.value.toUpperCase().trim() || 'OP-1';
    const score = parseInt(scoreVal.textContent.replace(/,/g, '')) || 0;
    const kills = parseInt(killsVal.textContent) || 0;
    
    // Add to local array
    const dateStr = new Date().toISOString().split('T')[0];
    this.leaderboard.push({
      name,
      kills,
      score,
      accuracy: Math.round(55 + Math.random() * 30), // Simulated accurate tracking
      date: dateStr
    });
    
    // Sort high to low
    this.leaderboard.sort((a, b) => b.score - a.score);
    // Cap at 10 items
    if (this.leaderboard.length > 10) this.leaderboard.pop();
    
    this._saveLeaderboard();
    this._renderLeaderboard();
  }

  _renderLeaderboard() {
    const body = document.getElementById('leaderboard-body');
    if (!body) return;
    
    body.innerHTML = '';
    this.leaderboard.forEach((row, i) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="table-rank">#${i + 1}</td>
        <td>${row.name}</td>
        <td>${row.kills}</td>
        <td class="table-score text-glow-cyan">${row.score.toLocaleString()}</td>
        <td>${row.accuracy}%</td>
        <td>${row.date}</td>
      `;
      body.appendChild(tr);
    });
  }

  // Visual screen transitions
  showScreen(screenId) {
    const screens = document.querySelectorAll('.screen');
    screens.forEach(s => s.classList.remove('active'));
    
    const target = document.getElementById(screenId);
    if (target) {
      target.classList.add('active');
    }
    
    // HUD overlay visibility toggling
    const hud = document.getElementById('game-hud');
    if (hud) {
      if (screenId === 'game-hud') {
        hud.style.display = 'block';
      } else {
        hud.style.display = 'none';
      }
    }
  }

  // Update HUD vital levels
  updateVitals(health, shield) {
    // Shield
    const shieldFill = document.getElementById('hud-shield-fill');
    const shieldVal = document.getElementById('hud-shield-val');
    if (shieldFill && shieldVal) {
      shieldFill.style.width = Math.max(0, Math.min(100, shield)) + '%';
      shieldVal.textContent = Math.round(shield);
    }
    
    // Health
    const healthFill = document.getElementById('hud-health-fill');
    const healthVal = document.getElementById('hud-health-val');
    const track = healthFill ? healthFill.parentElement : null;
    
    if (healthFill && healthVal) {
      healthFill.style.width = Math.max(0, Math.min(100, health)) + '%';
      healthVal.textContent = Math.round(health);
      
      // Flash red alert on low health (< 30)
      if (health < 30) {
        track.classList.add('critical');
      } else {
        track.classList.remove('critical');
      }
    }
  }

  // Update Ammo clip and reserves on HUD
  updateAmmo(clip, reserve, type, heatPercent = 0) {
    const numericSec = document.getElementById('ammo-numeric-display');
    const laserSec = document.getElementById('laser-heat-display');
    
    const clipVal = document.getElementById('hud-ammo-clip');
    const reserveVal = document.getElementById('hud-ammo-reserve');
    const heatFill = document.getElementById('hud-heat-fill');
    
    if (type === 'laser') {
      numericSec.classList.add('hidden');
      laserSec.classList.remove('hidden');
      
      if (heatFill) {
        heatFill.style.width = heatPercent + '%';
        // Fade green to red based on heat loading
        if (heatPercent > 75) {
          heatFill.style.backgroundColor = '#ff3344';
        } else if (heatPercent > 40) {
          heatFill.style.backgroundColor = '#ffaa00';
        } else {
          heatFill.style.backgroundColor = '#00ff66';
        }
      }
    } else {
      laserSec.classList.add('hidden');
      numericSec.classList.remove('hidden');
      
      if (clipVal) clipVal.textContent = clip;
      if (reserveVal) reserveVal.textContent = reserve;
    }
  }

  // Update Score, waves, and remaining timer on HUD
  updateMatchInfo(score, wave, timeSeconds) {
    const scoreVal = document.getElementById('hud-score');
    if (scoreVal) {
      // Pad score digits
      scoreVal.textContent = String(score).padStart(6, '0');
    }
    
    const waveVal = document.getElementById('hud-wave');
    if (waveVal) waveVal.textContent = wave;
    
    const timerVal = document.getElementById('hud-timer');
    if (timerVal) {
      const minutes = Math.floor(timeSeconds / 60);
      const seconds = Math.floor(timeSeconds % 60);
      timerVal.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
  }

  // Push tactical feed alerts
  addKillfeed(attacker, weapon, victim, isPlayerDead = false) {
    const feed = document.getElementById('hud-killfeed');
    if (!feed) return;
    
    const item = document.createElement('div');
    item.className = 'killfeed-item';
    if (isPlayerDead) item.classList.add('player-died');
    
    item.innerHTML = `
      <span class="kf-attacker">${attacker}</span>
      <span class="kf-weapon">[${weapon}]</span>
      <span class="kf-victim">${victim}</span>
    `;
    
    // Append to feed
    feed.appendChild(item);
    
    // Auto remove after 4 seconds
    setTimeout(() => {
      item.remove();
    }, 4000);
    
    // Keep feed trimmed to 5 items
    if (feed.children.length > 5) {
      feed.children[0].remove();
    }
  }

  // Show center sliding announcement banner (e.g. UAV active!)
  showAnnouncerBanner(titleText) {
    const banner = document.getElementById('announcer-banner');
    const title = document.getElementById('announcer-title');
    if (!banner || !title) return;
    
    title.textContent = titleText.toUpperCase();
    banner.classList.remove('hidden');
    
    // Hide after 3 seconds
    setTimeout(() => {
      banner.classList.add('hidden');
    }, 3000);
  }

  // Dynamic HUD hitmarker reticle flashes
  triggerHitmarker(isHeadshot = false) {
    const crosshair = document.getElementById('hud-crosshair');
    const hitmarker = document.querySelector('.hitmarker-x');
    if (!crosshair || !hitmarker) return;
    
    // Crosshair visual recoil expand
    crosshair.classList.add('firing');
    setTimeout(() => crosshair.classList.remove('firing'), 80);
    
    // Render Hitmarker crunch
    hitmarker.classList.remove('show', 'headshot');
    
    // Retrigger class for animations reset
    void hitmarker.offsetWidth;
    
    if (isHeadshot) hitmarker.classList.add('headshot');
    hitmarker.classList.add('show');
  }

  // Minimap Radar Canvas Rendering
  drawMinimap(playerCoords, playerAngle, walls, enemies, uavActive = false) {
    const canvas = document.getElementById('minimap-canvas');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const center = w / 2;
    
    // Clear radar grid
    ctx.fillStyle = 'rgba(6, 9, 14, 0.7)';
    ctx.fillRect(0, 0, w, h);
    
    // Drawing concentric radar sweep circles
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    
    ctx.beginPath(); ctx.arc(center, center, center * 0.4, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(center, center, center * 0.7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(center, center, center * 0.95, 0, Math.PI * 2); ctx.stroke();
    
    // Radar grid sweep lines
    ctx.beginPath();
    ctx.moveTo(center, 0); ctx.lineTo(center, h);
    ctx.moveTo(0, center); ctx.lineTo(w, center);
    ctx.stroke();

    // Map scaling ratio (maps map space 90x90 into radar 150x150)
    // Minimap boundary radius = center * 0.95
    const radarScale = (center * 0.9) / 45; // 45m map boundary radius

    // Save context to rotate map opposite of player rotation Y (representing typical circular rotating compass)
    ctx.save();
    ctx.translate(center, center);
    ctx.rotate(playerAngle); // Rotate relative to player looking yaw

    // 1. Draw registered solid structural block borders
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.25)';
    ctx.lineWidth = 1.5;
    
    for (const wall of walls) {
      if (wall.type === 'circle') {
        ctx.beginPath();
        ctx.arc(-playerCoords.x * radarScale, -playerCoords.z * radarScale, wall.radius * radarScale, 0, Math.PI * 2);
        ctx.stroke();
      } else if (wall.type === 'box') {
        const xVal = (-playerCoords.x + wall.minX) * radarScale;
        const zVal = (-playerCoords.z + wall.minZ) * radarScale;
        const width = (wall.maxX - wall.minX) * radarScale;
        const depth = (wall.maxZ - wall.minZ) * radarScale;
        ctx.strokeRect(xVal, zVal, width, depth);
      }
    }

    // 2. Draw AI drone coordinate dots (flashes on shots or UAV)
    const now = performance.now();
    for (const enemy of enemies) {
      if (enemy.isDead) continue;
      
      // UAV makes dots permanently visible. Otherwise, dots only flash if drone fired recently (< 1.2s)
      const firedRecently = (now - enemy.lastFireTime) < 1200;
      if (uavActive || firedRecently) {
        ctx.fillStyle = firedRecently ? 'rgba(255, 0, 50, 0.95)' : 'rgba(255, 120, 0, 0.75)';
        
        const dx = (enemy.mesh.position.x - playerCoords.x) * radarScale;
        const dz = (enemy.mesh.position.z - playerCoords.z) * radarScale;
        
        ctx.beginPath();
        ctx.arc(dx, dz, 4, 0, Math.PI * 2);
        ctx.fill();
        
        // Draw small red circle expanding for firing dots
        if (firedRecently) {
          ctx.strokeStyle = 'rgba(255, 0, 50, 0.4)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(dx, dz, 7, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    
    ctx.restore();

    // 3. Draw Player Triangle marker pinned perfectly at center (facing straight up since map rotates)
    ctx.fillStyle = '#00ffff';
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 4;
    
    ctx.beginPath();
    ctx.moveTo(center, center - 6);  // Tip
    ctx.lineTo(center - 5, center + 5);
    ctx.lineTo(center + 5, center + 5);
    ctx.closePath();
    ctx.fill();
    
    ctx.shadowBlur = 0; // Reset shadow
  }

  // Update killstreak slots LOCKED / READY HUD displays
  updateKillstreaks(killsStreak, activeStreaks) {
    const streaks = [
      { id: 'uav', kills: 3 },
      { id: 'airstrike', kills: 5 },
      { id: 'nuke', kills: 10 }
    ];

    streaks.forEach((str, i) => {
      const slot = document.getElementById(`streak-${str.id}`);
      if (!slot) return;
      
      const statusText = slot.querySelector('.streak-status');
      
      // Check if this streak was already used/active
      if (activeStreaks[str.id]) {
        slot.className = 'killstreak-slot active';
        if (statusText) statusText.textContent = 'ACTIVE';
      } else if (killsStreak >= str.kills) {
        // Ready for use!
        if (!slot.classList.contains('ready')) {
          slot.className = 'killstreak-slot ready';
          if (statusText) statusText.textContent = 'PRESS ' + (i + 1);
          synth.playAnnouncer(`${str.id.toUpperCase()} scorestreak authorized. Ready for deploy.`);
        }
      } else {
        // Still Locked
        slot.className = 'killstreak-slot locked';
        if (statusText) statusText.textContent = 'LOCKED';
      }
    });
  }

  // Display Nuke Warning Countdowns
  showNukeCountdown(secondsRemaining) {
    const countdown = document.getElementById('nuke-countdown-panel');
    const timerText = document.getElementById('nuke-timer-number');
    
    if (countdown && timerText) {
      countdown.classList.remove('hidden');
      timerText.textContent = secondsRemaining.toFixed(2);
    }
  }

  hideNukeCountdown() {
    const countdown = document.getElementById('nuke-countdown-panel');
    if (countdown) countdown.classList.add('hidden');
  }

  // Damage screen flash overlay activation
  flashDamageScreen() {
    const damageOverlay = document.getElementById('damage-overlay');
    if (!damageOverlay) return;
    
    damageOverlay.classList.remove('damaged');
    void damageOverlay.offsetWidth; // Trigger reflow to restart CSS animation
    damageOverlay.classList.add('damaged');
    
    synth.playPlayerDamage();
    
    // Remove class after animation cycles (300ms)
    setTimeout(() => {
      damageOverlay.classList.remove('damaged');
    }, 300);
  }
}
