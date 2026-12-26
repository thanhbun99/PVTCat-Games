/** Keyboard and multitouch input, independent from the game state machine. */
export function createControls({ surface, buttons = [], onPause = () => {}, onMap = () => {}, onCamera = () => {} }) {
  const bindings = new Map([
    ['KeyW', 'up'], ['ArrowUp', 'up'], ['KeyS', 'down'], ['ArrowDown', 'down'],
    ['KeyA', 'left'], ['ArrowLeft', 'left'], ['KeyD', 'right'], ['ArrowRight', 'right'],
    ['Space', 'fire'],
  ]);
  const actions = new Set(bindings.values());
  const heldKeys = new Set();
  const heldPointers = new Map();
  const touchButtons = Array.from(buttons);
  const listeners = [];
  let active = false;
  let destroyed = false;
  const originalTabIndex = surface?.getAttribute('tabindex');
  if (surface && originalTabIndex === null) surface.tabIndex = 0;

  function listen(target, event, callback, options) {
    target.addEventListener(event, callback, options);
    listeners.push(() => target.removeEventListener(event, callback, options));
  }

  function isEditable(target) {
    return target instanceof Element && (target.isContentEditable ||
      Boolean(target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]')));
  }

  function pointerHeld(action) {
    for (const pointer of heldPointers.values()) if (pointer.action === action) return true;
    return false;
  }

  function showTouches() {
    for (const button of touchButtons) {
      const held = pointerHeld(button.dataset.key);
      button.classList.toggle('is-held', held);
      button.dataset.held = String(held);
    }
  }

  function clear() {
    heldKeys.clear();
    const captures = Array.from(heldPointers.entries());
    heldPointers.clear();
    for (const [id, { button }] of captures) {
      try { if (button.hasPointerCapture?.(id)) button.releasePointerCapture(id); } catch { /* Capture can end before blur. */ }
    }
    showTouches();
  }

  function loseFocus() {
    const wasActive = active;
    // Both blur and visibilitychange may arrive for a single tab switch.
    active = false;
    clear();
    if (wasActive) onPause();
  }

  listen(window, 'keydown', (event) => {
    if (isEditable(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape') {
      if (!event.repeat) { event.preventDefault(); clear(); onPause(); }
      return;
    }
    if (!active || event.defaultPrevented) return;
    if (event.code === 'KeyM') {
      if (!event.repeat) { event.preventDefault(); onMap(); }
      return;
    }
    const cameraAction={KeyC:'cycle',KeyR:'reset',Equal:'in',Minus:'out',NumpadAdd:'in',NumpadSubtract:'out'}[event.code];
    if(cameraAction){
      event.preventDefault();
      if(!event.repeat||cameraAction==='in'||cameraAction==='out')onCamera(cameraAction);
      return;
    }
    if (!bindings.has(event.code)) return;
    // A focused menu/HUD button keeps its native Space activation. It never
    // fires a cannon at the same time as activating that button.
    if (event.code === 'Space' && event.target instanceof Element &&
        event.target.closest('button, a[href], [role="button"]')) return;
    event.preventDefault();
    heldKeys.add(event.code);
  });
  listen(window, 'keyup', (event) => heldKeys.delete(event.code));
  listen(window, 'blur', loseFocus);
  listen(document, 'visibilitychange', () => { if (document.hidden) loseFocus(); });

  if (surface) listen(surface, 'pointerdown', () => {
    if (active) surface.focus({ preventScroll: true });
  });

  for (const button of touchButtons) {
    const action = button.dataset.key;
    if (!actions.has(action)) continue;
    button.style.touchAction = 'none';
    listen(button, 'pointerdown', (event) => {
      if (!active || (event.pointerType === 'mouse' && event.button !== 0)) return;
      event.preventDefault();
      heldPointers.set(event.pointerId, { action, button });
      try { button.setPointerCapture(event.pointerId); } catch { /* Synthetic test events have no real capture. */ }
      showTouches();
    });
    const release = (event) => {
      heldPointers.delete(event.pointerId);
      showTouches();
    };
    listen(button, 'pointerup', release);
    listen(button, 'pointercancel', release);
    listen(button, 'lostpointercapture', release);
    listen(button, 'contextmenu', (event) => event.preventDefault());
  }

  return {
    isDown(action) {
      if (!active) return false;
      for (const key of heldKeys) if (bindings.get(key) === action) return true;
      return pointerHeld(action);
    },
    clear,
    setActive(value) {
      if (destroyed) return;
      active = Boolean(value);
      clear();
      if (active && surface) surface.focus({ preventScroll: true });
    },
    destroy() {
      active = false;
      destroyed = true;
      clear();
      for (const remove of listeners) remove();
      if (surface && originalTabIndex === null) surface.removeAttribute('tabindex');
    },
  };
}
