const status = document.getElementById('boot-status');
const slowLoad = setTimeout(() => {
  if (status?.isConnected) status.textContent = 'Đang tải đồ họa. Lần mở đầu tiên cần kết nối mạng.';
}, 6000);
try {
  const { bootGame } = await import('./main.js?v=0.5.2');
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
  const safe=document.createElement('button');safe.className='primary';safe.textContent='Mở ở mức Thấp (an toàn)';safe.onclick=()=>{const u=new URL(location.href);u.searchParams.set('safe','1');u.searchParams.set('release','0.5.2');location.href=u.href;};
  const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Chi tiết lỗi kỹ thuật';const log=document.createElement('pre');log.textContent=String(error?.message||error).slice(0,1200);log.style.cssText='max-width:min(85vw,600px);white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;text-align:left';details.append(summary,log);
  panel.append(title,message,retry,safe,details);app.append(panel);
} finally { clearTimeout(slowLoad); }
