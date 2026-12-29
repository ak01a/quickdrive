/**
 * Sleek Arcade HUD Overlay:
 * - Compact Circular SVG Tachometer + Speedometer Dial with live Gear Indicator & Nitro Rim!
 * - Supports both Single-Player / Online Multiplayer AND 2-Player Local Split-Screen (WASD vs Arrows)!
 * - Renders Millisecond Timer, Track Progress, PB Delta, Near-Miss Callouts, Rival Nameplates,
 *   and Passenger Ride-Along Spectate Controls.
 */

import { clamp, projectWorldToScreen } from '../engine/Math3D.js';




import { formatRaceTime, formatSignedDelta } from './Persistence.js';







const ARC_CIRCUMFERENCE = 2 * Math.PI * 52; // r=52 -> ~326.73
const ARC_SWEEP = ARC_CIRCUMFERENCE * 0.72; // 260 deg sweep

function createSpeedoDialMarkup(prefix, playerBadge= ''){
  return `
    <div class="compact-dial" id="${prefix}-wrap">
      ${playerBadge ? `<div class="dial-player-tag">${playerBadge}</div>` : ''}
      <svg class="dial-svg" viewBox="0 0 124 124">
        <circle class="dial-bg-ring" cx="62" cy="62" r="52"
          stroke-dasharray="${ARC_SWEEP.toFixed(1)} ${ARC_CIRCUMFERENCE.toFixed(1)}" />
        <circle class="dial-rpm-ring" id="${prefix}-rpm-arc" cx="62" cy="62" r="52"
          stroke-dasharray="0 ${ARC_CIRCUMFERENCE.toFixed(1)}" />
      </svg>
      <div class="dial-center">
        <div class="dial-gear" id="${prefix}-gear">1</div>
        <div class="dial-speed" id="${prefix}-speed">0</div>
        <div class="dial-unit">KM/H · <span id="${prefix}-rpm-txt">1.0k</span></div>
      </div>
      <div class="dial-nitro-track" title="Nitro Boost">
        <div class="dial-nitro-fill" id="${prefix}-nitro"></div>
      </div>
    </div>
  `;
}



export class HUD {
  root;
  singleDial;
  p1Dial;
  p2Dial;

  splitLayerEl;
  p1ProgFill;
  p2ProgFill;
  splitLeadBadge;

  singleLayerEl;
  timerEl;
  deltaEl;
  trackLabelEl;
  progFillEl;
  progTextEl;
  camBadgeEl;
  lightBadgeEl;
  fpsEl;
  calloutEl;
  feedEl;
  passengerBarEl;
  passengerTitleEl;
  nameplatesEl;

  calloutTimer = 0;
  feedItems= [];
  nameplatePool= [];
  projScratch= [0, 0, 0];
  frameScratch= {
    px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: -1,
    rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0,
    yaw: 0, pitch: 0, bank: 0,
  };

  onSpectateSwitch;
  onPassengerActionClick;
  onQuickRestartClick;

  constructor(container) {
    this.root = document.createElement('div');
    this.root.id = 'qd-hud';
    this.root.className = 'qd-hud hidden';
    this.root.innerHTML = `
      <div class="hud-nameplates" id="hud-nameplates"></div>

      <div class="hud-top">
        <div class="hud-track-header">
          <span class="hud-track-title" id="hud-track-label">W01-01 · SAKURA FOOTHILLS</span>
          <span class="hud-prog-pct" id="hud-prog-text">0%</span>
        </div>
        <div class="hud-progress-track" id="hud-single-prog-bar">
          <div class="hud-progress-fill" id="hud-prog-fill"></div>
        </div>
        <div class="hud-timer-row">
          <div class="hud-timer" id="hud-timer">00:00.000</div>
          <div class="hud-delta hidden" id="hud-delta">-0.00s</div>
        </div>
      </div>

      <div class="hud-callout hidden" id="hud-callout"></div>
      <div class="hud-feed" id="hud-feed"></div>

      <!-- Single-Player & Online HUD Layer -->
      <div id="hud-single-layer">
        <div class="hud-passenger-bar hidden" id="hud-passenger-bar">
          <div class="passenger-badge">PASSENGER RIDE-ALONG</div>
          <div class="passenger-driver" id="hud-passenger-title">RIDING WITH APEX_VALKYRIE</div>
          <div class="passenger-actions">
            <button type="button" class="p-btn" data-spec-nav="-1">◀ PREV</button>
            <button type="button" class="p-btn p-fun" data-p-act="horn">📣 HONK [H]</button>
            <button type="button" class="p-btn p-fun" data-p-act="lights">💡 FLASH [L]</button>
            <button type="button" class="p-btn p-fun" data-p-act="wipers">💦 WIPERS [F]</button>
            <button type="button" class="p-btn" data-spec-nav="1">NEXT ▶</button>
            <button type="button" class="p-btn p-restart" data-spec-restart="1">↻ RESTART [R]</button>
          </div>
        </div>

        <div class="hud-bottom-left">
          <div class="hud-keyhints">
            <span><kbd>R</kbd> Restart</span>
            <span><kbd>C</kbd> <em id="hud-cam-badge">COCKPIT</em></span>
            <span><kbd>H</kbd> Horn</span>
            <span><kbd>L</kbd> <em id="hud-light-badge">LIGHTS OFF</em></span>
            <span><kbd>F</kbd> Wipers</span>
            <span><kbd>ESC</kbd> Pause</span>
          </div>
          <div class="hud-fps" id="hud-fps">60 FPS · KEYBOARD</div>
        </div>

        <div class="hud-bottom-right-dial">
          ${createSpeedoDialMarkup('dial-main')}
        </div>
      </div>

      <!-- 2-Player Split-Screen HUD Layer (WASD vs Arrow Keys) -->
      <div id="hud-split-layer" class="hud-split-layer hidden">
        <div class="split-divider-line"></div>
        <div class="split-lead-pill" id="split-lead-pill">EVEN RACE</div>

        <div class="split-half split-left">
          <div class="split-p-bar-wrap">
            <span class="split-p-label p1-col">P1 (WASD + SHIFT)</span>
            <div class="split-p-bar"><div id="p1-prog-fill" class="p1-fill"></div></div>
          </div>
          <div class="split-hint"><kbd>W/A/S/D</kbd> Drive · <kbd>SHIFT</kbd> Nitro · <kbd>C</kbd> Cam</div>
          <div class="split-dial-anchor">${createSpeedoDialMarkup('dial-p1', 'P1 · WASD')}</div>
        </div>

        <div class="split-half split-right">
          <div class="split-p-bar-wrap">
            <span class="split-p-label p2-col">P2 (ARROWS + ENTER)</span>
            <div class="split-p-bar"><div id="p2-prog-fill" class="p2-fill"></div></div>
          </div>
          <div class="split-hint"><kbd>ARROWS</kbd> Drive · <kbd>ENTER</kbd> Nitro · <kbd>M</kbd> Cam</div>
          <div class="split-dial-anchor">${createSpeedoDialMarkup('dial-p2', 'P2 · ARROWS')}</div>
        </div>
      </div>
    `;
    container.appendChild(this.root);

    const bindDial = (prefix)=> ({
      wrap: this.root.querySelector(`#${prefix}-wrap`),
      rpmArc: this.root.querySelector(`#${prefix}-rpm-arc`) ,
      gearEl: this.root.querySelector(`#${prefix}-gear`),
      speedEl: this.root.querySelector(`#${prefix}-speed`),
      rpmTxt: this.root.querySelector(`#${prefix}-rpm-txt`),
      nitroEl: this.root.querySelector(`#${prefix}-nitro`),
      lastGear: 1,
    });

    this.singleDial = bindDial('dial-main');
    this.p1Dial = bindDial('dial-p1');
    this.p2Dial = bindDial('dial-p2');

    this.singleLayerEl = this.root.querySelector('#hud-single-layer');
    this.splitLayerEl = this.root.querySelector('#hud-split-layer');
    this.p1ProgFill = this.root.querySelector('#p1-prog-fill');
    this.p2ProgFill = this.root.querySelector('#p2-prog-fill');
    this.splitLeadBadge = this.root.querySelector('#split-lead-pill');

    this.timerEl = this.root.querySelector('#hud-timer');
    this.deltaEl = this.root.querySelector('#hud-delta');
    this.trackLabelEl = this.root.querySelector('#hud-track-label');
    this.progFillEl = this.root.querySelector('#hud-prog-fill');
    this.progTextEl = this.root.querySelector('#hud-prog-text');
    this.camBadgeEl = this.root.querySelector('#hud-cam-badge');
    this.lightBadgeEl = this.root.querySelector('#hud-light-badge');
    this.fpsEl = this.root.querySelector('#hud-fps');
    this.calloutEl = this.root.querySelector('#hud-callout');
    this.feedEl = this.root.querySelector('#hud-feed');
    this.passengerBarEl = this.root.querySelector('#hud-passenger-bar');
    this.passengerTitleEl = this.root.querySelector('#hud-passenger-title');
    this.nameplatesEl = this.root.querySelector('#hud-nameplates');

    for (let i = 0; i < 12; i++) {
      const np = document.createElement('div');
      np.className = 'hud-nameplate hidden';
      this.nameplatesEl.appendChild(np);
      this.nameplatePool.push(np);
    }

    this.passengerBarEl.addEventListener('click', (e) => {
      const btn = (e.target ).closest('button');
      if (!btn) return;
      const nav = btn.getAttribute('data-spec-nav');
      if (nav) {
        this.onSpectateSwitch?.(Number(nav) < 0 ? -1 : 1);
        return;
      }
      const act = btn.getAttribute('data-p-act') ;
      if (act) {
        this.onPassengerActionClick?.(act);
        return;
      }
      if (btn.hasAttribute('data-spec-restart')) {
        this.onQuickRestartClick?.();
      }
    });
  }

  renderDial(refs, d){
    const kmh = Math.round(d.speedKmh);
    refs.speedEl.textContent = String(kmh);
    refs.gearEl.textContent = d.crashed ? '!' : String(d.gear);
    refs.lastGear = d.gear;

    const rpmFrac = clamp(d.rpmNorm, 0, 1);
    const arcLen = rpmFrac * ARC_SWEEP;
    refs.rpmArc.setAttribute('stroke-dasharray', `${arcLen.toFixed(1)} ${ARC_CIRCUMFERENCE.toFixed(1)}`);
    refs.rpmArc.classList.toggle('redline', rpmFrac >= 0.86);

    refs.rpmTxt.textContent = `${(d.rpm / 1000).toFixed(1)}k`;
    refs.nitroEl.style.width = `${Math.round(clamp(d.nitroCharge, 0, 1) * 100)}%`;
    refs.nitroEl.classList.toggle('boosting', d.boosting);
  }

  showCallout(text, tone= 'cyan', durationSec= 0.95){
    this.calloutEl.textContent = text;
    this.calloutEl.className = `hud-callout tone-${tone}`;
    this.calloutTimer = durationSec;
  }

  pushFeedMessage(text){
    this.feedItems.unshift({ text, ttl: 3.6 });
    if (this.feedItems.length > 4) this.feedItems.length = 4;
    this.renderFeed();
  }

  clearFeed(){
    this.feedItems.length = 0;
    this.feedEl.innerHTML = '';
    this.calloutTimer = 0;
    this.calloutEl.classList.add('hidden');
  }

  renderFeed(){
    this.feedEl.innerHTML = this.feedItems
      .map((item) => `<div class="hud-feed-item">${item.text}</div>`)
      .join('');
  }

  update(dt, state){
    if (!state.visible) {
      this.root.classList.add('hidden');
      return;
    }
    this.root.classList.remove('hidden');

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) {
        this.calloutEl.classList.add('hidden');
      }
    }

    if (this.feedItems.length > 0) {
      let changed = false;
      for (let i = this.feedItems.length - 1; i >= 0; i--) {
        this.feedItems[i].ttl -= dt;
        if (this.feedItems[i].ttl <= 0) {
          this.feedItems.splice(i, 1);
          changed = true;
        }
      }
      if (changed) this.renderFeed();
    }

    this.timerEl.textContent = formatRaceTime(state.runTimeSec);

    // 2-Player Split-Screen Mode vs Single-Screen Mode
    if (state.splitScreen) {
      this.singleLayerEl.classList.add('hidden');
      this.splitLayerEl.classList.remove('hidden');
      this.deltaEl.classList.add('hidden');

      const sp = state.splitScreen;
      this.trackLabelEl.textContent = `${state.track.code} · ${state.track.name.toUpperCase()} · 2P DUEL`;
      const leadPct = Math.max(sp.p1.progressPct, sp.p2.progressPct);
      this.progFillEl.style.width = `${clamp(leadPct, 0, 100).toFixed(1)}%`;
      this.progTextEl.textContent = `${Math.floor(clamp(leadPct, 0, 100))}%`;

      this.p1ProgFill.style.width = `${clamp(sp.p1.progressPct, 0, 100).toFixed(1)}%`;
      this.p2ProgFill.style.width = `${clamp(sp.p2.progressPct, 0, 100).toFixed(1)}%`;

      const gap = Math.round(Math.abs(sp.leadGapMeters));
      if (gap < 2) {
        this.splitLeadBadge.textContent = 'NECK & NECK';
      } else if (sp.leadGapMeters > 0) {
        this.splitLeadBadge.textContent = `P1 LEADS +${gap}m`;
      } else {
        this.splitLeadBadge.textContent = `P2 LEADS +${gap}m`;
      }

      this.renderDial(this.p1Dial, sp.p1);
      this.renderDial(this.p2Dial, sp.p2);
      return;
    }

    this.splitLayerEl.classList.add('hidden');
    this.singleLayerEl.classList.remove('hidden');

    this.renderDial(this.singleDial, state.dial);

    if (state.pbDeltaSec !== null) {
      this.deltaEl.classList.remove('hidden');
      this.deltaEl.textContent = `PB ${formatSignedDelta(state.pbDeltaSec)}`;
      this.deltaEl.className = state.pbDeltaSec <= 0
        ? 'hud-delta delta-ahead'
        : 'hud-delta delta-behind';
    } else {
      this.deltaEl.classList.add('hidden');
    }

    const modeSuffix = state.isMultiplayer
      ? ` · MP (${state.survivingCount}/${state.totalDrivers} ALIVE)`
      : (state.isEndless ? ' · ENDLESS' : (state.careerCashBanner ? ` · ${state.careerCashBanner}` : ` (${state.biome.name.toUpperCase()})`));
    this.trackLabelEl.textContent = `${state.track.code} · ${state.track.name.toUpperCase()}${modeSuffix}`;

    if (state.isEndless) {
      const km = Math.max(0, state.distanceMeters ?? 0) / 1000;
      const bestKm = Math.max(km, (state.bestEndlessMeters ?? 0) / 1000);
      const kmMilestonePct = ((km % 1.0) * 100);
      this.progFillEl.style.width = `${kmMilestonePct.toFixed(1)}%`;
      this.progTextEl.textContent = `${km.toFixed(2)} KM · BEST ${bestKm.toFixed(2)} KM`;
    } else {
      const pct = clamp(state.progressPct, 0, 100);
      this.progFillEl.style.width = `${pct.toFixed(1)}%`;
      this.progTextEl.textContent = `${Math.floor(pct)}%`;
    }

    this.camBadgeEl.textContent = state.cameraMode === 'cockpit' ? 'COCKPIT' : 'CHASE';
    this.lightBadgeEl.textContent = state.headlightsOn ? 'LIGHTS ON' : 'LIGHTS OFF';
    this.fpsEl.textContent = `${state.fps} FPS · ${state.activeDevice.toUpperCase()}`;

    if (state.spectatingTarget) {
      this.passengerBarEl.classList.remove('hidden');
      const rPct = Math.round(clamp((state.spectatingTarget.s / state.track.lengthMeters) * 100, 0, 100));
      this.passengerTitleEl.textContent =
        `RIDING SHOTGUN WITH ${state.spectatingTarget.name.toUpperCase()} · ${Math.round(state.spectatingTarget.speedKmh)} KM/H (${rPct}%)`;
    } else {
      this.passengerBarEl.classList.add('hidden');
    }
  }

  updateRivalNameplates(
    visible,
    rivals,
    focusS,
    spectatedId,
    viewProjMat,
    trackGen){
    if (!visible || rivals.length === 0) {
      for (const np of this.nameplatePool) np.classList.add('hidden');
      return;
    }

    let slot = 0;
    for (let i = 0; i < rivals.length && slot < this.nameplatePool.length; i++) {
      const r = rivals[i];
      if (r.id === spectatedId) continue;
      const ds = r.s - focusS;
      if (ds < -10 || ds > 175) continue;

      trackGen.sampleRoad(r.s, this.frameScratch);
      const wx = this.frameScratch.px + this.frameScratch.rx * r.lateralOffset + this.frameScratch.ux * 1.95;
      const wy = this.frameScratch.py + this.frameScratch.ry * r.lateralOffset + this.frameScratch.uy * 1.95;
      const wz = this.frameScratch.pz + this.frameScratch.rz * r.lateralOffset + this.frameScratch.uz * 1.95;

      if (projectWorldToScreen(viewProjMat, wx, wy, wz, this.projScratch)) {
        const el = this.nameplatePool[slot++];
        el.classList.remove('hidden');
        el.style.left = `${(this.projScratch[0] * 100).toFixed(2)}%`;
        el.style.top = `${(this.projScratch[1] * 100).toFixed(2)}%`;
        el.style.borderColor = r.colorHex;
        el.textContent = r.crashed ? `💥 ${r.name}` : r.name;
      }
    }

    for (let i = slot; i < this.nameplatePool.length; i++) {
      this.nameplatePool[i].classList.add('hidden');
    }
  }
}
