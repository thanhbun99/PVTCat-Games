import { VERSION, WEATHER_LABELS, TREASURE_COUNT } from './config.js?v=0.6.12';

const anchor = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="4" r="2.2"/><path d="M12 6.5V21M7 10h10M3 14c0 4 4 7 9 7s9-3 9-7M3 14l-2 2m2-2 3 2m15-2 2 2m-2-2-3 2"/></svg>';
const settings = prefix => `
  <div class="settings-grid">
    <label for="${prefix}-quality">Chất lượng đồ họa<select id="${prefix}-quality" data-setting="quality">
      <option value="low">Thấp</option><option value="medium" selected>Cân bằng</option><option value="high">Cao</option><option value="ultra">Ultra — Siêu cao</option>
    </select></label>
    <label for="${prefix}-weather">Khung cảnh<select id="${prefix}-weather" data-setting="weather">
      ${Object.entries(WEATHER_LABELS).map(([v, label]) => `<option value="${v}" ${v === 'day' ? 'selected' : ''}>${label}</option>`).join('')}
    </select></label>
    <button class="setting-switch" type="button" data-action="sound" aria-pressed="false"><span>Âm thanh:</span><strong data-sound-label>Tắt</strong></button>
  </div>`;

export function createUI(container) {
  container.innerHTML = `
    <div id="world" aria-label="Thế giới Hải Trình"></div>
    <div id="vignette" aria-hidden="true"></div><div id="damage-flash" aria-hidden="true"></div>
    <section id="menu" aria-label="Trang chính của Hải Trình">
      <header class="menu-header"><a class="wordmark" href="https://github.com/thanhbun99/PVTCat-Games" target="_blank" rel="noopener">${anchor}<span>PVTCAT<span class="brand-slash"> / </span>GAMES</span></a><span class="version">ALPHA ${VERSION}</span></header>
      <div class="menu-content">
        <p class="eyebrow"><span></span> QUẦN ĐẢO GIÓ NAM</p>
        <h1>HẢI<br><span>TRÌNH</span><i>01</i></h1>
        <p class="intro-copy">${TREASURE_COUNT} rương kho báu giữa quần đảo Gió Nam mở rộng.<br>Căng buồm và khám phá biển cả.</p>
        <div class="menu-actions"><button id="play" class="primary" disabled>Đang chuẩn bị…</button><button id="explore" class="secondary" disabled>Khám phá</button></div>
        <p class="mode-hint">Ra khơi: tìm kho báu và chiến đấu với hải tặc.<br>Khám phá: tự do du ngoạn, không có tàu địch.</p>
        ${settings('menu')}
        <p id="error" role="alert" hidden></p>
      </div>
      <div class="scene-caption" aria-hidden="true"><span class="scene-line"></span><span>GIÓ NAM<br><strong>Căng buồm ra khơi.</strong></span></div>
      <footer class="menu-footer"><span><kbd>W A S D</kbd> hoặc <kbd>↑ ↓ ← →</kbd>: Lái tàu <span class="separator">·</span> <kbd>Phím cách</kbd>: Bắn <span class="separator">·</span> <kbd>M</kbd>: Hải đồ <span class="separator">·</span> <kbd>C</kbd>: Góc nhìn <span class="separator">·</span> <kbd>Esc</kbd>: Tạm dừng</span><span class="touch-copy">Hỗ trợ bàn phím và cảm ứng</span></footer>
    </section>
    <header id="hud" hidden>
      <div class="hud-stats">
        <div class="hud-stat"><span class="label">KHO BÁU</span><strong id="score">0 <em>/ ${TREASURE_COUNT}</em></strong></div>
        <div class="hud-stat health-stat"><span class="label">ĐỘ BỀN</span><strong id="health">100<em>%</em></strong><div class="health-track"><span id="health-fill"></span></div></div>
        <div class="hud-stat"><span class="label">ĐIỂM</span><strong id="points">0</strong></div>
      </div>
      <div class="hud-right"><span id="fps" class="fps">— FPS</span><button id="pause" class="glass-button" aria-label="Tạm dừng và cài đặt"><span aria-hidden="true">Ⅱ</span> Tạm dừng</button></div>
    </header>
    <section id="camera-tools" hidden aria-label="Điều khiển góc nhìn">
      <select id="camera-mode" aria-label="Góc nhìn" title="C: Đổi góc nhìn">
        <option value="tactical">Chiến thuật</option><option value="chase">Sau tàu</option><option value="cinematic">Sát mặt biển</option><option value="deck">Trên boong</option>
      </select>
      <button type="button" data-camera="out" aria-label="Thu nhỏ" title="Thu nhỏ (−)">−</button>
      <button type="button" data-camera="in" aria-label="Phóng to" title="Phóng to (+)">+</button>
      <button type="button" data-camera="reset" aria-label="Đặt lại góc nhìn" title="Đặt lại (R)">↺</button>
    </section>
    <section id="navigation" hidden aria-label="Hải đồ và la bàn">
      <div id="map-panel" class="chart-panel">
        <div class="chart-heading"><span>HẢI ĐỒ</span><div class="chart-actions"><button id="map-zoom" type="button" aria-label="Chuyển sang hải đồ cận cảnh" aria-pressed="false">Toàn vùng</button><button id="map-toggle" aria-label="Phóng to hải đồ" aria-expanded="false">↗</button></div></div>
        <canvas id="minimap" aria-label="Hải đồ: tàu của bạn màu trắng, kho báu màu vàng, tàu địch màu đỏ"></canvas>
        <div class="chart-legend"><span class="legend-ship">Tàu của bạn</span><span class="legend-treasure">Kho báu</span><span class="legend-enemy">Hải tặc</span></div>
        <div class="compass"><span id="bearing">N · 180°</span><span id="weather-label">Trời nắng</span></div>
      </div>
    </section>
    <div id="mission" class="mission" hidden><span class="mission-dot"></span><span id="mission-text">Thu thập ${TREASURE_COUNT} kho báu</span></div>
    <div id="toast" role="status" aria-live="polite" hidden></div>
    <div id="touch" hidden aria-label="Điều khiển cảm ứng">
      <div class="dpad"><span></span><button data-key="up" aria-label="Tiến">↑</button><span></span><button data-key="left" aria-label="Rẽ trái">←</button><button data-key="down" aria-label="Lùi">↓</button><button data-key="right" aria-label="Rẽ phải">→</button></div>
      <button class="fire-button" data-key="fire" aria-label="Bắn đại bác"><span class="crosshair" aria-hidden="true"></span><span>BẮN</span></button>
    </div>
    <section id="end" class="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="end-title" hidden>
      <div class="modal-card"><span class="modal-anchor">${anchor}</span><p class="eyebrow" id="end-kicker">HẢI TRÌNH</p><h2 id="end-title">Tạm dừng</h2><p id="end-text"></p>
        <div id="pause-settings">${settings('pause')}</div>
        <div class="end-actions"><button id="resume" class="primary">Tiếp tục</button><button id="home" class="secondary">Về bến</button></div>
        <p id="pause-help" class="subtle">Esc: tiếp tục · M: hải đồ · C: góc nhìn · R: đặt lại. Kéo trên vùng biển để xoay; cuộn chuột hoặc chụm hai ngón để thu phóng.</p>
      </div>
    </section>
  `;
  const el = id => container.querySelector(`#${id}`);
  let toastTimer;
  const media = matchMedia('(any-pointer:coarse)');
  // Expansion belongs to the UI; the minimap renderer only draws chart pixels.
  // Update the visible panel and every button indicator together, including resets.
  function setMapExpanded(open) {
    el('map-panel').classList.toggle('expanded', open);
    el('map-toggle').setAttribute('aria-expanded', String(open));
    el('map-toggle').setAttribute('aria-label', open ? 'Thu nhỏ hải đồ' : 'Phóng to hải đồ');
    el('map-toggle').textContent = open ? '↙' : '↗';
  }
  setMapExpanded(false);
  return {
    el,
    ready() { el('play').disabled = el('explore').disabled = false; el('play').textContent = 'Ra khơi →'; },
    showMode(mode) {
      const playing = mode === 'play', menu = mode === 'menu';
      el('menu').hidden = !menu;
      el('hud').hidden = !playing;
      el('camera-tools').hidden=!playing;
      el('navigation').hidden = !playing;
      el('mission').hidden = !playing;
      el('touch').hidden = !playing || !media.matches;
      el('end').hidden = menu || playing;
      el('toast').hidden = true;
      container.dataset.mode = mode;
      if (!playing) setMapExpanded(false);
    },
    stats(score, hp, points) {
      el('score').innerHTML = `${score} <em>/ ${TREASURE_COUNT}</em>`;
      el('health').innerHTML = `${Math.max(0, Math.ceil(hp))}<em>%</em>`;
      el('health-fill').style.width = `${Math.max(0, hp)}%`;
      el('health-fill').classList.toggle('danger', hp <= 30);
      el('points').textContent = String(points);
    },
    settings(values) {
      for (const select of container.querySelectorAll('[data-setting]')) select.value = values[select.dataset.setting];
      el('weather-label').textContent = WEATHER_LABELS[values.weather];
    },
    sound(enabled) {
      for (const button of container.querySelectorAll('[data-action="sound"]')) {
        button.setAttribute('aria-pressed', String(enabled));
        button.querySelector('[data-sound-label]').textContent = enabled ? 'Bật' : 'Tắt';
      }
    },
    setMapZoom(near) {
      const button=el('map-zoom');
      button.textContent=near?'Cận cảnh':'Toàn vùng';
      button.setAttribute('aria-pressed',String(near));
      button.setAttribute('aria-label',near?'Chuyển sang hải đồ toàn vùng':'Chuyển sang hải đồ cận cảnh');
    },
    toggleMap() {
      setMapExpanded(!el('map-panel').classList.contains('expanded'));
    },
    toast(message) {
      clearTimeout(toastTimer); el('toast').textContent = message; el('toast').hidden = false;
      toastTimer = setTimeout(() => { el('toast').hidden = true; }, 2500);
    },
    error(message) { el('error').hidden = false; el('error').textContent = message; },
  };
}
