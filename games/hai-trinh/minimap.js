import { ISLANDS, WORLD_LIMIT, coastlineRadius } from './config.js?v=0.4.0';

export function createMinimap(canvas) {
  const context = canvas.getContext('2d');
  const size = 320, center = size / 2, scale = 2.12;
  canvas.width = canvas.height = size;
  // Terrain is static; only the ship, enemies and remaining treasure redraw.
  const background = document.createElement('canvas');
  background.width = background.height = size;
  const bg = background.getContext('2d');
  bg.fillStyle = '#0c2e38'; bg.fillRect(0, 0, size, size);
  bg.strokeStyle = '#bad3c410'; bg.lineWidth = 1;
  for (let i = 28; i < size; i += 22) {
    bg.beginPath(); bg.moveTo(i, 0); bg.lineTo(i, size); bg.moveTo(0, i); bg.lineTo(size, i); bg.stroke();
  }
  bg.save(); bg.translate(center, center); bg.scale(scale, scale);
  bg.strokeStyle = '#b7ccbd42'; bg.setLineDash([1, 2]); bg.lineWidth = .4;
  bg.strokeRect(-WORLD_LIMIT, -WORLD_LIMIT, WORLD_LIMIT * 2, WORLD_LIMIT * 2); bg.setLineDash([]);
  for (const island of ISLANDS) {
    bg.beginPath();
    for (let i = 0; i <= 48; i++) {
      const angle = i / 48 * Math.PI * 2, r = coastlineRadius(island, angle);
      const x = island.x + Math.cos(angle) * r, z = island.z + Math.sin(angle) * r;
      if (i) bg.lineTo(x, z); else bg.moveTo(x, z);
    }
    bg.fillStyle = '#638c70'; bg.fill(); bg.strokeStyle = '#c9bf7e'; bg.lineWidth = .5; bg.stroke();
  }
  bg.restore();
  bg.fillStyle = '#adc8c3'; bg.font = '12px system-ui'; bg.textAlign = 'center';
  bg.fillText('B', center, 15); bg.fillText('N', center, size - 6);
  bg.fillText('T', 10, center + 4); bg.fillText('Đ', size - 10, center + 4);
  let elapsed = .2;
  return {
    update(dt, player, heading, treasures, enemies) {
      elapsed += dt;
      if (elapsed < .1) return; // 10Hz is enough for navigation.
      elapsed = 0;
      context.drawImage(background, 0, 0);
      context.save(); context.translate(center, center); context.scale(scale, scale);
      context.fillStyle = '#ebc87c';
      for (const t of treasures) {
        if (t.collected) continue;
        const { x, z } = t.ship ? t.ship.position : t.position;
        context.beginPath(); context.moveTo(x, z - 1.8); context.lineTo(x + 1.5, z);
        context.lineTo(x, z + 1.8); context.lineTo(x - 1.5, z); context.closePath(); context.fill();
      }
      context.fillStyle = '#ee8d74';
      for (const e of enemies) {
        if (e.hp <= 0 || !e.ship.visible) continue;
        context.beginPath(); context.arc(e.ship.position.x, e.ship.position.z, 1.5, 0, Math.PI * 2); context.fill();
      }
      context.translate(player.position.x, player.position.z);
      context.rotate(-heading); // local +Z is south on the chart.
      context.beginPath(); context.moveTo(0, 4); context.lineTo(-2.3, -2.7);
      context.lineTo(0, -1.7); context.lineTo(2.3, -2.7); context.closePath();
      context.fillStyle = '#ffffff'; context.fill(); context.strokeStyle = '#082630'; context.lineWidth = .6; context.stroke();
      context.restore();
    },
  };
}
