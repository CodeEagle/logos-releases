/**
 * 言灵大陆 · 原生主机级左下角半透触控虚拟摇杆 + 疾风冲刺与跳跃按钮 (`web-shell/virtual-stick.js`)
 *
 * 仅在 `stageMode === "town"` 且无底部对话抽屉遮挡时平滑显现，
 * 支持多点触控拇指连续拖拽（PointerEvent + TouchEvent 双通道兜底，滑出圆盘外仍持续跟随）、
 * 疾行锁定 (`⚡疾`) 与一键腾空跳跃 (`🪽跳`)，与右半屏单指旋转镜头、3D 点地寻路及键盘 `WASD/Space` 无缝共存。
 */

export function createVirtualStickController(stageWrap) {
  const root = document.createElement("div");
  root.id = "virtual-stick-root";
  root.innerHTML = `
    <style>
      #virtual-stick-root {
        position: absolute;
        left: 18px;
        bottom: calc(60px + env(safe-area-inset-bottom, 0px));
        z-index: 12;
        display: flex;
        align-items: flex-end;
        gap: 10px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.18s ease;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
      }
      #virtual-stick-root.visible {
        opacity: 1;
        pointer-events: auto;
      }
      #vstick-pad {
        position: relative;
        width: 96px;
        height: 96px;
        border-radius: 50%;
        background: radial-gradient(circle, rgba(24, 17, 12, 0.46) 0%, rgba(16, 11, 8, 0.76) 100%);
        border: 1.8px solid rgba(212, 163, 89, 0.68);
        box-shadow: 0 8px 22px rgba(0, 0, 0, 0.42), inset 0 0 12px rgba(253, 224, 71, 0.14);
        touch-action: none;
        cursor: grab;
      }
      #vstick-pad::before {
        content: "";
        position: absolute;
        inset: -12px;
        border-radius: 50%;
      }
      #vstick-pad::after {
        content: "";
        position: absolute;
        inset: 14px;
        border-radius: 50%;
        border: 1px dashed rgba(212, 163, 89, 0.3);
        pointer-events: none;
      }
      #vstick-pad.dragging {
        border-color: rgba(254, 240, 138, 0.95);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5), 0 0 16px rgba(250, 204, 21, 0.28);
      }
      #vstick-knob {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 40px;
        height: 40px;
        margin-left: -20px;
        margin-top: -20px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #fef08a 0%, #c89d46 58%, #78350f 100%);
        border: 1.6px solid #fef9c3;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.55);
        pointer-events: none;
        transition: transform 0.1s ease-out;
      }
      #vstick-pad.dragging #vstick-knob {
        transition: none;
      }
      .vstick-btn-col {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      #vstick-sprint, #vstick-jump {
        appearance: none;
        width: 46px;
        height: 46px;
        border-radius: 50%;
        color: #ecfdf5;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.44);
      }
      #vstick-sprint {
        background: rgba(20, 48, 34, 0.82);
        border: 1.6px solid rgba(110, 231, 183, 0.78);
      }
      #vstick-sprint.active {
        background: rgba(5, 150, 105, 0.94);
        border-color: #fef08a;
        color: #fef9c3;
      }
      #vstick-jump {
        background: rgba(30, 58, 138, 0.84);
        border: 1.6px solid rgba(147, 197, 253, 0.85);
        color: #eff6ff;
      }
      #vstick-jump:active {
        background: rgba(37, 99, 235, 0.95);
        border-color: #fef08a;
      }
      @media (max-width: 640px) {
        #virtual-stick-root {
          left: 14px;
          bottom: calc(96px + env(safe-area-inset-bottom, 0px));
        }
        #vstick-pad {
          width: 90px;
          height: 90px;
        }
      }
    </style>
    <div id="vstick-pad" aria-label="漫游摇杆">
      <div id="vstick-knob"></div>
    </div>
    <div class="vstick-btn-col">
      <button id="vstick-jump" type="button" title="腾空跳跃 (Space)">🪽跳</button>
      <button id="vstick-sprint" type="button" title="按住或切换疾行">⚡疾</button>
    </div>
  `;
  stageWrap.appendChild(root);

  const pad = root.querySelector("#vstick-pad");
  const knob = root.querySelector("#vstick-knob");
  const sprintBtn = root.querySelector("#vstick-sprint");
  const jumpBtn = root.querySelector("#vstick-jump");

  let activePointerId = null;
  let activeTouchId = null;
  let stickX = 0;
  let stickZ = 0;
  let sprintLatched = false;
  let sprintHeld = false;
  let pendingJump = false;

  const MAX_RADIUS = 32;

  function updateKnobFromClient(clientX, clientY) {
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_RADIUS, dist);
    const ux = dist > 0.001 ? dx / dist : 0;
    const uy = dist > 0.001 ? dy / dist : 0;
    const kx = ux * clamped;
    const ky = uy * clamped;
    knob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
    stickX = Math.max(-1, Math.min(1, kx / MAX_RADIUS));
    stickZ = Math.max(-1, Math.min(1, ky / MAX_RADIUS));
  }

  function resetStick() {
    activePointerId = null;
    activeTouchId = null;
    stickX = 0;
    stickZ = 0;
    pad.classList.remove("dragging");
    knob.style.transform = "translate(0px, 0px)";
  }

  pad.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    ev.preventDefault();
    ev.stopPropagation();
    activePointerId = ev.pointerId;
    activeTouchId = null;
    pad.classList.add("dragging");
    try {
      pad.setPointerCapture?.(ev.pointerId);
    } catch {}
    updateKnobFromClient(ev.clientX, ev.clientY);
  });

  const onWindowPointerMove = (ev) => {
    if (activePointerId === null || ev.pointerId !== activePointerId) return;
    ev.preventDefault();
    updateKnobFromClient(ev.clientX, ev.clientY);
  };

  const onWindowPointerEnd = (ev) => {
    if (activePointerId === null) return;
    if (ev && ev.pointerId !== undefined && ev.pointerId !== activePointerId) return;
    resetStick();
  };

  window.addEventListener("pointermove", onWindowPointerMove, { passive: false });
  window.addEventListener("pointerup", onWindowPointerEnd);
  window.addEventListener("pointercancel", onWindowPointerEnd);

  pad.addEventListener(
    "touchstart",
    (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (activePointerId !== null) return;
      const t = ev.changedTouches?.[0];
      if (!t) return;
      activeTouchId = t.identifier;
      pad.classList.add("dragging");
      updateKnobFromClient(t.clientX, t.clientY);
    },
    { passive: false },
  );

  window.addEventListener(
    "touchmove",
    (ev) => {
      if (activeTouchId === null) return;
      for (let i = 0; i < ev.changedTouches.length; i += 1) {
        const t = ev.changedTouches[i];
        if (t && t.identifier === activeTouchId) {
          ev.preventDefault();
          updateKnobFromClient(t.clientX, t.clientY);
          break;
        }
      }
    },
    { passive: false },
  );

  const onWindowTouchEnd = (ev) => {
    if (activeTouchId === null) return;
    for (let i = 0; i < ev.changedTouches.length; i += 1) {
      const t = ev.changedTouches[i];
      if (t && t.identifier === activeTouchId) {
        resetStick();
        break;
      }
    }
  };
  window.addEventListener("touchend", onWindowTouchEnd);
  window.addEventListener("touchcancel", onWindowTouchEnd);
  window.addEventListener("blur", resetStick);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) resetStick();
  });

  sprintBtn.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    sprintHeld = true;
    sprintLatched = !sprintLatched;
    sprintBtn.classList.toggle("active", sprintLatched || sprintHeld);
  });
  sprintBtn.addEventListener(
    "touchstart",
    (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    },
    { passive: false },
  );
  const endSprint = () => {
    sprintHeld = false;
    sprintBtn.classList.toggle("active", sprintLatched);
  };
  window.addEventListener("pointerup", endSprint);
  window.addEventListener("pointercancel", endSprint);
  window.addEventListener("touchend", endSprint);

  if (jumpBtn) {
    jumpBtn.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      pendingJump = true;
    });
    jumpBtn.addEventListener(
      "touchstart",
      (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        pendingJump = true;
      },
      { passive: false },
    );
  }

  return {
    setVisible(show) {
      root.classList.toggle("visible", Boolean(show));
      if (!show && (activePointerId !== null || activeTouchId !== null)) {
        resetStick();
      }
    },
    consumeJump() {
      const j = pendingJump;
      pendingJump = false;
      return j;
    },
    readState() {
      return {
        moveX: stickX,
        moveZ: stickZ,
        sprint: sprintHeld || sprintLatched || Math.hypot(stickX, stickZ) > 0.92,
      };
    },
  };
}
