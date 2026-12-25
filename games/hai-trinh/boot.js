const status = document.getElementById('boot-status');
const slowLoad = setTimeout(() => {
  if (status?.isConnected) status.textContent = 'Đang tải đồ họa. Lần mở đầu tiên cần kết nối mạng.';
}, 6000);
try {
  const { bootGame } = await import('./main.js?v=0.3.0-r2');
  await bootGame();
} catch (error) {
  console.error('[Hải Trình] Startup failed', error);
  const app = document.getElementById('app');
  app.replaceChildren();
  const panel = document.createElement('section'); panel.className = 'boot-screen';
  const title = document.createElement('strong'); title.textContent = 'Hải Trình';
  const message = document.createElement('p');
  message.textContent = 'Chưa thể mở thế giới 3D. Kiểm tra kết nối mạng và tăng tốc đồ họa của trình duyệt, rồi tải lại trang.';
  const retry = document.createElement('button'); retry.className = 'primary'; retry.textContent = 'Tải lại'; retry.onclick = () => location.reload();
  panel.append(title, message, retry); app.append(panel);
} finally { clearTimeout(slowLoad); }
