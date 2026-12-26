import * as T from '../../shared/three.js';
import { VERSION, ISLANDS, ENEMY_SPAWNS, TREASURE_SPAWNS, TREASURE_COUNT, PLAYER_RADIUS, WEATHER_LABELS, coastlineRadius, isBlocked, clamp, angleDelta, seededRandom } from './config.js?v=0.6.12';
import { createUI } from './ui.js?v=0.6.12';
import { createWorld } from './world.js?v=0.6.12';
import { createShip, animateShip, setShipQuality, setShipNightLight } from './ships.js?v=0.6.12';
import { createOcean } from './ocean.js?v=0.6.12';
import { createWeather } from './weather.js?v=0.6.12';
import { createCombat } from './combat.js?v=0.6.12';
import { createControls } from './controls.js?v=0.6.12';
import { createCameraRig, clearCamera, attachCameraInput } from './camera.js?v=0.6.12';
import { createAudio } from './audio.js?v=0.6.12';
import { createMinimap } from './minimap.js?v=0.6.12';

const SETTINGS_KEY = 'pvtcat.hai-trinh.settings.v1';
function readSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { /* Private browsing may disable storage. */ }
  return {
    quality: ['low', 'medium', 'high', 'ultra'].includes(saved.quality) ? saved.quality : 'medium',
    weather: Object.hasOwn(WEATHER_LABELS, saved.weather) ? saved.weather : 'day',
    sound: saved.sound === true,
  };
}

/** One small state machine owns the round; visual systems cannot change scores. */
export async function bootGame() {
  const container = document.getElementById('app');
  const ui = createUI(container);
  const settings = readSettings();
  if(new URLSearchParams(location.search).get('safe')==='1')settings.quality='low';
  // Ultra is opt-in per session until the new mode is verified on real GPUs.
  else if(settings.quality==='ultra')settings.quality='high';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(43, innerWidth / innerHeight, .1, 420);
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label', 'Vùng biển Hải Trình. Dùng WASD hoặc phím mũi tên để lái tàu.');
  ui.el('world').appendChild(renderer.domElement);

  const hemisphere = new T.HemisphereLight(0xcce6e1, 0x37534c, 1.7);
  const sun = new T.DirectionalLight(0xffe6bc, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -68, right: 68, top: 68, bottom: -68, near: 1, far: 200 });
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = .055;
  scene.add(hemisphere, sun, sun.target);

  const world = createWorld(scene);
  const blocked = (x, z, radius = 0) => isBlocked(x, z, radius, world.obstacles);
  const ocean = createOcean(scene);
  const audio = createAudio();
  const weather = createWeather(scene,{sun,hemisphere,renderer,reduceMotion,onThunder:()=>audio.play('thunder')});
  const minimap = createMinimap(ui.el('minimap'));
  const player = createShip();
  scene.add(player);
  const enemies = ENEMY_SPAWNS.map(([x, z]) => {
    const ship = createShip({ enemy: true }); scene.add(ship);
    return { ship, x, z, hp: 3, cooldown: 2, heading: 0, sinking: 0, speed: 0 };
  });

  const chestWood = new T.MeshStandardMaterial({ color: '#765139', roughness: .8 });
  const chestGold = new T.MeshStandardMaterial({ color: '#d9ae52', metalness: .35, roughness: .4, emissive: '#5d3c09', emissiveIntensity: .25 });
  const chestBody = new T.BoxGeometry(1.05, .6, .75), lid = new T.BoxGeometry(1.12, .13, .80), band = new T.BoxGeometry(.14, .63, .78);
  const haloGeo = new T.TorusGeometry(1.28, .035, 4, 32);
  const haloMat = new T.MeshBasicMaterial({ color: '#ffdc85', transparent: true, opacity: .8 });
  const treasures = TREASURE_SPAWNS.map(([x, z], index) => {
    const object = new T.Group();
    const body = new T.Mesh(chestBody, chestWood); body.castShadow = true; object.add(body);
    const top = new T.Mesh(lid, chestGold); top.position.y = .32; object.add(top);
    for (const sign of [-1, 1]) { const strap = new T.Mesh(band, chestGold); strap.position.x = sign * .32; object.add(strap); }
    const halo = new T.Mesh(haloGeo, haloMat); halo.rotation.x = -Math.PI / 2; halo.position.y = -.25; object.add(halo);
    object.position.set(x, .6, z); scene.add(object);
    return { object, position: object.position, collected: false, index };
  });

  let mode = 'menu', exploring = false, score = 0, hp = 100, points = 0;
  let heading = Math.PI, speed = 0, cooldown = 0, simTime = 0, time = 0;
  let damageFlash = 0, stopped = false, requestId, rng = seededRandom();
  const cameraTarget = new T.Vector3(), cameraPosition = new T.Vector3();
  const cameraRig=createCameraRig();let lastCameraView='menu';
  const combat = createCombat(scene, {
    blocked,
    onFire(hostile) { if (!hostile) audio.play('cannon'); },
    onPlayerHit(damage) {
      if (mode !== 'play' || hp <= 0) return;
      hp = Math.max(0, hp - damage); damageFlash = .7; audio.play('hit');
      ui.stats(score, hp, points);
    },
    onEnemyHit(enemy, damage) {
      if (mode !== 'play' || enemy.hp <= 0) return;
      enemy.hp = Math.max(0, enemy.hp - damage);
      if (enemy.hp === 0) {
        enemy.sinking = .01;
        combat.burst(new T.Vector3(enemy.ship.position.x,1.15,enemy.ship.position.z), 'explosion'); audio.play('explosion');
        points += 150; ui.stats(score, hp, points); ui.toast('+150 · Đánh chìm tàu hải tặc');
      }
    },
  });

  const controls = createControls({
    surface: renderer.domElement,
    buttons: container.querySelectorAll('[data-key]'),
    onPause: togglePause,
    onMap: () => { if (mode === 'play') ui.toggleMap(); },
    onCamera:action=>changeCamera(action),
  });

  const cameraInput=attachCameraInput(renderer.domElement,cameraRig);
  function changeCamera(action){
    if(mode!=='play')return;
    if(action==='cycle')cameraRig.cycle();
    else if(action==='reset')cameraRig.reset();
    else if(action==='in')cameraRig.magnify(.85);
    else if(action==='out')cameraRig.magnify(1/.85);
    else cameraRig.select(action);
    ui.el('camera-mode').value=cameraRig.mode;
    renderer.domElement.focus({preventScroll:true});
  }
  ui.el('camera-mode').addEventListener('change',e=>changeCamera(e.target.value));
  for(const button of container.querySelectorAll('[data-camera]'))button.addEventListener('click',()=>changeCamera(button.dataset.camera));

  function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* Settings still work in memory. */ } }
  function applyPixelRatio() {
    const level=settings.quality;
    const cap=level==='ultra'?Math.min(2,Math.sqrt(6500000/Math.max(1,innerWidth*innerHeight))):level==='high'?1.8:level==='medium'?1.25:1;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,cap));
  }
  function applyQuality() {
    const level = settings.quality;
    const ultra = level === 'ultra', high = level === 'high';
    // Ultra uses native pixel density up to 2x; cap total pixels for large displays.
    applyPixelRatio();
    const enabled = level !== 'low';
    const shadowSize = Math.min(renderer.capabilities.maxTextureSize, ultra ? 4096 : high ? 2048 : 1024);
    renderer.shadowMap.enabled = enabled;
    if (sun.shadow.mapSize.x !== shadowSize && sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.needsUpdate = true;
    scene.traverse(object => {
      if (object.material) for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.needsUpdate = true;
    });
    world.setQuality(level); ocean.setQuality(level); weather.setQuality(level); combat.setQuality(level); setShipQuality(level);
    renderer.setSize(innerWidth, innerHeight);
  }
  function updateShadowCenter(){
    const x=Math.round(player.position.x),z=Math.round(player.position.z);
    sun.target.position.set(x,0,z);sun.position.copy(weather.lightDirection).multiplyScalar(85).add(sun.target.position);
  }
  function syncNight(){world.setNightLight(weather.nightLight);setShipNightLight(weather.nightLight);}
  function applyWeather(immediate=false) {
    const snap=immediate||mode==='pause'||mode==='end'||reduceMotion;
    weather.setPreset(settings.weather,snap);ocean.setWeather(settings.weather,snap);
    if(snap)weather.update(0,time,player.position);
    updateShadowCenter();syncNight();
  }
  function setMode(next) {
    mode = next;
    ui.showMode(mode);
    controls.setActive(mode === 'play');cameraInput.setActive(mode==='play');
    audio.setActive(mode === 'play' || mode === 'menu');
  }
  async function unlockAudio() {
    if (!settings.sound || audio.enabled) return;
    try { await audio.setEnabled(true); ui.sound(true); }
    catch { settings.sound = false; ui.sound(false); saveSettings(); }
  }
  function clearRound() {
    score = 0; hp = 100; points = 0; speed = 0; cooldown = 0; simTime = 0; damageFlash = 0;
    heading = Math.PI; rng = seededRandom(94721); combat.clear(); controls.clear(); ocean.resetWakes();
    player.position.set(0, 0, 0); player.rotation.set(0, heading, 0); player.visible = true;
    for (const enemy of enemies) {
      enemy.hp = 3; enemy.cooldown = 2 + rng(); enemy.sinking = 0; enemy.speed = 0;
      enemy.heading = Math.atan2(-enemy.x, -enemy.z);
      enemy.ship.position.set(enemy.x, 0, enemy.z);
      enemy.ship.rotation.set(0, enemy.heading, 0);
      enemy.ship.visible = !exploring;
    }
    for (const t of treasures) { t.collected = false; t.object.visible = true; }
    ui.stats(score, hp, points);
  }
  function start(free = false) {
    exploring = free; clearRound();cameraRig.select('tactical');ui.el('camera-mode').value=cameraRig.mode;setMode('play');
    ui.el('mission-text').textContent = free ? 'Tự do khám phá quần đảo và tìm kho báu' : `Tìm đủ ${TREASURE_COUNT} kho báu · Nhấn phím cách để bắn`;
    cameraTarget.set(0, .8, 0); positionCamera(true);
    void unlockAudio();
  }
  function showResult(won) {
    setMode('end');
    ui.el('end-kicker').textContent = won ? 'HẢI TRÌNH HOÀN THÀNH' : 'HẸN NGÀY RA KHƠI';
    ui.el('end-title').textContent = won ? 'Đã tìm đủ kho báu!' : 'Tàu đã chìm';
    ui.el('end-text').textContent = `${score}/${TREASURE_COUNT} kho báu · ${points} điểm · ${Math.floor(simTime / 60)} phút ${Math.floor(simTime % 60)} giây`;
    ui.el('resume').textContent = 'Chơi lại';
    ui.el('pause-settings').hidden = true; ui.el('pause-help').hidden = true;
    ui.el('resume').focus();
  }
  function togglePause() {
    if (mode === 'play') {
      setMode('pause');
      ui.el('end-kicker').textContent = 'TẠM DỪNG HẢI TRÌNH';
      ui.el('end-title').textContent = 'Tạm dừng';
      ui.el('end-text').textContent = 'Bạn có thể đổi cài đặt hoặc tiếp tục chuyến đi.';
      ui.el('resume').textContent = 'Tiếp tục';
      ui.el('pause-settings').hidden = false; ui.el('pause-help').hidden = false;
      ui.el('resume').focus();
    } else if (mode === 'pause') setMode('play');
  }
  function home() {
    exploring = false; clearRound(); setMode('menu');
    ui.el('play').focus(); positionCamera(true);
  }

  ui.el('play').onclick = () => start(false);
  ui.el('explore').onclick = () => start(true);
  ui.el('pause').onclick = togglePause;
  ui.el('resume').onclick = () => mode === 'pause' ? setMode('play') : start(exploring);
  ui.el('home').onclick = home;
  ui.el('map-toggle').onclick = () => { ui.toggleMap(); renderer.domElement.focus({ preventScroll: true }); };
  ui.el('map-zoom').onclick=()=>{ui.setMapZoom(minimap.toggleZoom());renderer.domElement.focus({preventScroll:true});};
  for (const select of container.querySelectorAll('[data-setting]')) {
    select.addEventListener('change', () => {
      settings[select.dataset.setting] = select.value;
      if(select.dataset.setting==='quality'){
        const requested=settings.quality;
        try{tryQuality(requested);}
        catch(error){
          console.error('[Hải Trình] Quality fallback',requested,error);
          try{tryQuality(requested==='ultra'?'high':'low');}
          catch(fallbackError){console.error('[Hải Trình] High fallback',fallbackError);try{tryQuality('low');}catch(finalError){
            stopped=true;controls.setActive(false);audio.setActive(false);cancelAnimationFrame(requestId);
            ui.error('Lỗi đồ họa: '+String(finalError.message||finalError).slice(0,200));
            ui.el('play').disabled=ui.el('explore').disabled=true;
          }}
          ui.toast('Không chạy được mức '+requested+'. Đã thử giảm đồ họa.');
        }
      }else applyWeather();
      ui.settings(settings);saveSettings();
    });
  }
  for (const button of container.querySelectorAll('[data-action="sound"]')) {
    button.addEventListener('click', async () => {
      const desired = !settings.sound;
      try { await audio.setEnabled(desired); settings.sound = desired; ui.sound(desired); saveSettings(); }
      catch { ui.toast('Không bật được âm thanh. Hãy thử lại.'); }
    });
  }

  // Terrain and live vessels use separate contact tests.
  function canMove(object,x,z,radius){
    if(blocked(x,z,radius))return false;
    const minDistance=radius+PLAYER_RADIUS+.25;
    function clearOf(other){
      if(other===object||!other.visible)return true;
      const before=Math.hypot(object.position.x-other.position.x,object.position.z-other.position.z);
      const after=Math.hypot(x-other.position.x,z-other.position.z);
      return after>=minDistance||(before<minDistance&&after>before+1e-6);
    }
    return clearOf(player)&&enemies.every(e=>e.hp<=0||clearOf(e.ship));
  }
  function tryMove(object, direction, distance, radius) {
    const dx = Math.sin(direction) * distance, dz = Math.cos(direction) * distance;
    const x = object.position.x + dx, z = object.position.z + dz;
    if (canMove(object, x, z, radius)) { object.position.x = x; object.position.z = z; return true; }
    // Sliding parallel to a coast avoids the old repeated bounce/sticking.
    let moved = false;
    if (canMove(object, x, object.position.z, radius)) { object.position.x = x; moved = true; }
    if (canMove(object, object.position.x, z, radius)) { object.position.z = z; moved = true; }
    return moved;
  }
  function updateEnemies(dt) {
    for (const enemy of enemies) {
      if (enemy.hp <= 0) {
        if (enemy.ship.visible) {
          enemy.sinking += dt;
          const t=Math.min(1,enemy.sinking/5.5);
          enemy.ship.position.y=-4.95*t*t;
          enemy.ship.rotation.z=Math.min(.92,enemy.sinking*.22);
          enemy.ship.rotation.x=Math.min(.35,enemy.sinking*.065);
          combat.damage(enemy.ship,0,dt,true);
          if (enemy.sinking > 5.5) enemy.ship.visible = false;
        }
        continue;
      }
      enemy.speed=0;
      if (exploring) continue;
      const p = enemy.ship.position;
      const distance = Math.hypot(player.position.x - p.x, player.position.z - p.z);
      const aim = Math.atan2(player.position.x - p.x, player.position.z - p.z);
      if (distance < 38) {
        let wanted = aim;
        if (distance > 8) {
          // Prefer the nearest open direction when an island blocks pursuit.
          for (const offset of [0, .55, -.55, 1.1, -1.1, 1.75, -1.75, Math.PI]) {
            const candidate = aim + offset;
            if (canMove(enemy.ship, p.x + Math.sin(candidate) * 4, p.z + Math.cos(candidate) * 4, PLAYER_RADIUS)) { wanted = candidate; break; }
          }
        }
        enemy.heading += clamp(angleDelta(wanted, enemy.heading), -dt * 1.1, dt * 1.1);
        const prevX=p.x, prevZ=p.z;
        if (distance > 7) tryMove(enemy.ship, enemy.heading, 3.1 * dt, PLAYER_RADIUS);
        enemy.speed=dt>0?Math.hypot(p.x-prevX,p.z-prevZ)/dt:0;
        enemy.cooldown -= dt;
        if (distance < 20 && enemy.cooldown <= 0 && Math.abs(angleDelta(aim, enemy.heading)) < .22) {
          combat.fire(enemy.ship, enemy.heading, true); enemy.cooldown = 2.7 + rng();
        }
      }
      enemy.ship.rotation.y = enemy.heading;
      enemy.ship.userData.farCloth=distance>55;
      animateShip(enemy.ship, time + enemy.x, enemy.speed, weather.roughness, 0);
      ocean.alignShip(enemy.ship,time);
      combat.damage(enemy.ship,enemy.hp/3,dt);
    }
  }
  function simulate(dt) {
    simTime += dt;
    const steer = Number(controls.isDown('left')) - Number(controls.isDown('right'));
    heading += steer * dt * 1.85;
    const desired = controls.isDown('up') ? 10 : controls.isDown('down') ? -4 : 0;
    speed += (desired - speed) * (1 - Math.exp(-dt * 2.4));
    if (!tryMove(player, heading, speed * dt, PLAYER_RADIUS)) speed *= .6;
    player.rotation.y = heading;
    animateShip(player, time, speed, weather.roughness, steer);
    ocean.alignShip(player,time);
    cooldown -= dt;
    if (controls.isDown('fire') && cooldown <= 0) { combat.fire(player, heading); cooldown = .38; }
    for (const t of treasures) {
      if (!t.collected && Math.hypot(t.position.x - player.position.x, t.position.z - player.position.z) < 2.15) {
        t.collected = true; t.object.visible = false; score++; points += 100;
        combat.burst(t.position, 'treasure'); audio.play('treasure'); ui.stats(score, hp, points);
        ui.toast(`+100 · Kho báu ${score}/${TREASURE_COUNT}`);
        if (exploring && score === TREASURE_COUNT) ui.el('mission-text').textContent = `Đã tìm đủ ${TREASURE_COUNT} kho báu · Bạn có thể tiếp tục khám phá`;
      }
    }
    updateEnemies(dt);
    combat.damage(player,hp/100,dt);
    combat.update(dt, player, enemies);
    if (hp <= 0) showResult(false);
    else if (score === TREASURE_COUNT && !exploring) showResult(true);
  }

  function positionCamera(immediate = false, dt = 1 / 60) {
    let desiredFov=43;
    if (mode === 'menu') {
      player.position.set(0, 0, 0); player.rotation.y = -.75 + (reduceMotion ? 0 : Math.sin(time * .10) * .14);
      animateShip(player, reduceMotion ? 0 : time, 0, weather.roughness, 0);
      ocean.alignShip(player,time);
      const portrait = innerWidth < 650;
      cameraTarget.set(portrait ? -1 : -5.3, .3, -.5);
      cameraPosition.set(portrait ? 18 : 19, portrait ? 26 : 20.5, 28);
      lastCameraView='menu';
    } else {
      const view=cameraRig.mode,deck=view==='deck';
      immediate=immediate||lastCameraView==='menu'||(lastCameraView!==view&&(deck||lastCameraView==='deck'));
      cameraRig.update(dt,immediate||reduceMotion);
      const p=cameraRig.pose(player.position,heading,innerWidth<600,player.userData.visual?.position.y||0);
      const eye=deck?p.eye:clearCamera(p.eye,p.target,ISLANDS,coastlineRadius);
      cameraTarget.set(p.target.x,p.target.y,p.target.z);cameraPosition.set(eye.x,eye.y,eye.z);
      desiredFov=p.fov;lastCameraView=view;
    }
    if(immediate||reduceMotion||mode!=='menu'&&cameraRig.mode==='deck')camera.position.copy(cameraPosition);
    else camera.position.lerp(cameraPosition,1-Math.exp(-dt*7));
    if(mode!=='menu'&&cameraRig.mode!=='deck'){
      const safe=clearCamera(camera.position,cameraTarget,ISLANDS,coastlineRadius);
      camera.position.set(safe.x,safe.y,safe.z);
    }
    const nextFov=immediate||reduceMotion?desiredFov:camera.fov+(desiredFov-camera.fov)*(1-Math.exp(-dt*8));
    if(Math.abs(camera.fov-nextFov)>.01){camera.fov=nextFov;camera.updateProjectionMatrix();}
    camera.lookAt(cameraTarget);
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    applyPixelRatio(); renderer.setSize(innerWidth, innerHeight); positionCamera(true);
  }
  addEventListener('resize', resize);
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    if (mode === 'play') togglePause();
    stopped = true; cancelAnimationFrame(requestId);
    ui.toast('Kết nối đồ họa bị gián đoạn. Hãy tải lại trang để tiếp tục.');
  });

  // Keep the game clock honest at low FPS using bounded fixed simulation steps.
  // Time spent on another tab never advances a round.
  let last = performance.now(), fpsTime = 0, fpsFrames = 0, uiTime = 0;
  function frame(now) {
    if (stopped) return;
    try {
      const elapsed = Math.max(0, (now - last) / 1000); last = now;
      const dt = document.hidden ? 0 : Math.min(.1, elapsed);
      const animating = mode === 'play' || mode === 'menu';
      const visualDt = animating ? dt : 0;
      if (animating) time += dt;
      if (mode === 'play') {
        let remaining = dt;
        while (remaining > .00001 && mode === 'play') { const step = Math.min(1 / 60, remaining); simulate(step); remaining -= step; }
      }
      if (animating) {
        world.update(visualDt, time);
        weather.update(visualDt, time, player.position);syncNight();
        ocean.update(visualDt,time,player,mode==='play'?speed:0,mode==='play'&&!exploring?enemies:[]);
        for (const t of treasures) if (!t.collected) {
          t.position.y = .65 + Math.sin(time * 1.8 + t.index) * .1;
          t.object.rotation.y = time * .24 + t.index;
        }
        positionCamera(false, dt);
        audio.update(dt,time,weather.stormAmount);
      }
      damageFlash = Math.max(0, damageFlash - dt * 2);
      ui.el('damage-flash').style.opacity = String(damageFlash * .45);
      uiTime += dt;
      if (mode === 'play') {
        minimap.update(dt, player, heading, treasures, enemies);
        if (uiTime > .15) {
          const degrees = ((180 - heading * 180 / Math.PI) % 360 + 360) % 360;
          const names = ['B', 'ĐB', 'Đ', 'ĐN', 'N', 'TN', 'T', 'TB'];
          ui.el('bearing').textContent = `${names[Math.round(degrees / 45) % 8]} · ${Math.round(degrees)}°`;
          uiTime = 0;
        }
      }
      if (!document.hidden) { fpsTime += elapsed; fpsFrames++; }
      if (fpsTime >= .7) { ui.el('fps').textContent = `${Math.round(fpsFrames / fpsTime)} FPS`; fpsTime = 0; fpsFrames = 0; }
      updateShadowCenter();renderer.render(scene, camera);
      requestId = requestAnimationFrame(frame);
    } catch (error) {
      stopped = true; controls.setActive(false); audio.setActive(false);
      console.error('[Hải Trình] Render failed', error);
      ui.showMode('menu'); ui.error('Không thể tiếp tục dựng hình. Hãy tải lại trang và thử mức đồ họa Thấp.');
      ui.el('play').disabled = ui.el('explore').disabled = true;
    }
  }

  applyWeather(true); ui.sound(settings.sound);
  clearRound(); setMode('menu'); positionCamera(true); world.update(0, 0); weather.update(0, 0, player.position); ocean.update(0, 0, player, 0);
  // Compile and draw before enabling the start buttons; JS syntax alone cannot
  // detect invalid GLSL. Shader diagnostics stay available in the console.
  let shaderFailure = false,shaderErrorText='';
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    shaderFailure = true;
    shaderErrorText=[gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)].filter(Boolean).join('\n').slice(0,1200);
    console.error('[Hải Trình] Shader compile failure', gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment));
  };
  function tryQuality(level){
    settings.quality=level;shaderFailure=false;shaderErrorText='';
    applyQuality();updateShadowCenter();
    ocean.probeShaders(()=>combat.probeShaders(()=>{renderer.compile(scene,camera);renderer.render(scene,camera);}));
    if(shaderFailure)throw new Error(shaderErrorText||'Không biên dịch được shader WebGL.');
    if(renderer.getContext().isContextLost())throw new Error('WebGL context lost');
  }
  const requested=settings.quality;
  try{tryQuality(requested);}
  catch(error){
    console.error('[Hải Trình] First render failed',requested,error);
    if(requested==='low')throw error;
    try{tryQuality('low');}catch(finalError){throw new Error('Dựng hình mức '+requested+': '+String(error.message||error)+' | Mức thấp: '+String(finalError.message||finalError));}
    ui.toast('Đã mở ở mức Thấp do lỗi đồ họa.');saveSettings();
  }
  ui.settings(settings);
  ui.ready(); container.dataset.version = VERSION;
  requestId = requestAnimationFrame(frame);
  // Read-only diagnostics support verification without exposing gameplay cheats.
  window.PVTCatGame = Object.freeze({
    version: VERSION,
    snapshot: () => ({ mode, exploring, score, hp, points, speed: +speed.toFixed(3), heading,
      player: { x: +player.position.x.toFixed(3), z: +player.position.z.toFixed(3) },
      quality: settings.quality, weather: settings.weather, audio: audio.enabled,
      camera: {...cameraRig.snapshot(),fov:camera.fov,position:{x:camera.position.x,y:camera.position.y,z:camera.position.z}},
      activeShots: combat.activeShots, activeEffects:combat.activeEffects, enemyCount: enemies.filter(e => e.hp > 0 && e.ship.visible).length,
      renderCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
      shaderFailure,
    }),
  });
}
