import {newGame,loadData} from './simulation.js?v=0.5.3';
import {SAVE_KEY,PREFS_KEY,normalizePreferences,readPreferences,summary} from './preferences.js?v=0.5.3';
import {createAudio} from './audio.js?v=0.5.3';
const $=q=>document.querySelector(q);
let storage;try{storage=localStorage;}catch{storage={getItem:()=>null,setItem:()=>{throw Error('Storage disabled');}};}
let prefs=readPreferences(storage),game=null,busy=false,running=false;
const audio=createAudio(prefs);
const rawSave=()=>{try{return storage.getItem(SAVE_KEY);}catch{return null;}};
const checkpoint=()=>loadData(rawSave());
const validSession=()=>game&&game.snapshot().phase!=='lost';
function persist(){try{storage.setItem(PREFS_KEY,JSON.stringify(prefs));$('#settings-note').textContent='Thiết lập được lưu trên trình duyệt này.';}catch{$('#settings-note').textContent='Không lưu được thiết lập. Thay đổi vẫn áp dụng cho phiên này.';}}
function updateQualityNote(){const texts={low:'Giới hạn 30 khung hình/giây; tắt bóng đổ và cỏ nhỏ.',medium:'Giới hạn 60 khung hình/giây; bóng 1024, mật độ cỏ vừa.',high:'Giới hạn 60 khung hình/giây; bóng 2048, cỏ đầy đủ. Tốc độ thực tế tùy thiết bị.'};$('#quality-note').textContent=texts[prefs.quality];}
function renderMenu(){const s=validSession()?game.snapshot():checkpoint();$('#continue-game').disabled=!s;$('#continue-game').textContent=validSession()?'Tiếp tục phiên chơi':s?'Tiếp tục làng đã lưu':'Chưa có bản lưu';$('#save-preview').textContent=s?`${s.people} dân · ${s.guards.length} lính · đợt ${s.wave}/5` :rawSave()?'Không đọc được bản lưu cũ. Chưa tự động xóa dữ liệu.':'Bắt đầu với 12 dân làng và một vùng đất ven rừng.';}
function showTitle(){game?.suspend();running=false;audio.setActive(false);$('#settings').close();$('#result').close();$('#title-screen').hidden=false;$('#hud').hidden=true;$('#hud').inert=true;$('#world').inert=true;renderMenu();(validSession()||checkpoint()?$('#continue-game'):$('#start-game')).focus();}
function progress(stage){$('#loading').hidden=false;$('#load-message').textContent={engine:'Đang tải thư viện 3D...',scene:'Đang tạo vật liệu và dựng ngôi làng...',frame:'Đang chuẩn bị khung hình đầu tiên...'}[stage];$('#load-stage').textContent={engine:'1 / 3 · THƯ VIỆN',scene:'2 / 3 · THẾ GIỚI',frame:'3 / 3 · HIỂN THỊ'}[stage];}
function fail(error){console.error('[Thành Làng]',error);busy=false;game?.suspend();audio.setActive(false);$('#loading').hidden=true;$('#result').close();$('#settings').close();$('#failure-detail').textContent=String(error?.message||error).slice(0,600);if(!$('#failure').open)$('#failure').showModal();}
function outcome(phase,state){const won=phase==='won',s=summary(state);$('#result').dataset.outcome=phase;$('#result-eyebrow').textContent=won?'PHÒNG THỦ THÀNH CÔNG':'TUYẾN PHÒNG THỦ THẤT THỦ';$('#result-title').textContent=won?'Làng vẫn đứng vững.':'Ngôi làng đã thất thủ.';$('#result-desc').textContent=won?'Bạn đã vượt qua 5 đợt tấn công. Tiếp tục xây dựng hoặc bắt đầu một ngôi làng mới.':'Nhà chính bị phá hủy. Bản lưu trước đợt tấn công vẫn được giữ để bạn bố trí lại phòng thủ.';$('#result-stats').textContent=`Đợt ${s.wave}/5  ·  ${s.people} dân  ·  ${s.guards} lính  ·  ${s.buildings} công trình`;$('#result-continue').hidden=!won;$('#result-restore').hidden=won||!checkpoint();$('#result').showModal();audio.setActive(true);audio.unlock().then(()=>audio.play(phase));}
async function launch(nextState=null){
 if(busy)return;busy=true;audio.unlock();$('#settings').close();$('#result').close();$('#confirm-new').close();
 $('#title-screen').hidden=true;$('#hud').inert=true;$('#world').inert=true;progress('engine');
 try{
  if(!game){const {boot}=await import('./game.js?v=0.5.3');game=await boot({initialState:nextState||checkpoint()||newGame(),preferences:prefs,audio,onProgress:progress,onOutcome:outcome,onFatal:fail,onRunChange:value=>{running=value;audio.setActive((value||$('#result').open)&&!document.hidden);}});game.save();}
  else if(nextState)game.reset(nextState);else game.resume();
  $('#loading').hidden=true;$('#hud').hidden=false;$('#hud').inert=false;$('#world').inert=false;
  const canvas=$('#world canvas');if(canvas){canvas.tabIndex=0;canvas.focus();}
 }catch(error){fail(error);}finally{busy=false;}
}
function requestNew(){if(rawSave()||game){$('#confirm-new').showModal();}else launch(newGame());}
$('#start-game').onclick=requestNew;
$('#continue-game').onclick=()=>launch(validSession()?null:checkpoint());
$('#confirm-start').onclick=()=>launch(newGame());
$('#title-settings').onclick=()=>$('#settings').showModal();
$('#title-return').onclick=showTitle;
$('#new-game').onclick=requestNew;
$('#result-continue').onclick=()=>{$('#result').close();game.resume();$('#world canvas')?.focus();};
$('#result-restore').onclick=()=>{const s=checkpoint();if(s)launch(s);};
$('#result-new').onclick=requestNew;
$('#result-title-button').onclick=showTitle;
$('#result').addEventListener('cancel',e=>{e.preventDefault();showTitle();});
$('#failure-reload').onclick=()=>location.reload();
$('#failure-safe').onclick=()=>{prefs.quality='low';persist();location.reload();};
$('#failure').addEventListener('cancel',e=>e.preventDefault());
$('#quality').value=prefs.quality;updateQualityNote();
$('#quality').onchange=e=>{prefs=normalizePreferences({...prefs,quality:e.target.value});game?.setQuality(prefs.quality);updateQualityNote();persist();};
$('#sound-enabled').checked=prefs.sound;$('#ambient-enabled').checked=prefs.ambient;
$('#volume').value=Math.round(prefs.volume*100);$('#volume-value').textContent=Math.round(prefs.volume*100)+'%';
function applyAudio(){audio.configure(prefs);if(prefs.sound)audio.unlock().then(ok=>{if(!ok)$('#audio-note').textContent='Trình duyệt không cho phép âm thanh; game vẫn chạy bình thường.';});}
$('#sound-enabled').onchange=e=>{prefs.sound=e.target.checked;applyAudio();persist();};
$('#ambient-enabled').onchange=e=>{prefs.ambient=e.target.checked;applyAudio();persist();};
$('#volume').oninput=e=>{prefs.volume=Number(e.target.value)/100;$('#volume-value').textContent=e.target.value+'%';audio.configure(prefs);};
$('#volume').onchange=persist;
document.addEventListener('click',e=>{if(e.target.closest('button:not(:disabled)'))audio.play('ui');});
document.addEventListener('visibilitychange',()=>audio.setActive((running||$('#result').open)&&!document.hidden));
window.addEventListener('pagehide',()=>{game?.save();audio.setActive(false);});
$('#loading').hidden=true;$('#hud').hidden=true;$('#world').inert=true;renderMenu();
