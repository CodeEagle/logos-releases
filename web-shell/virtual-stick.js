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
        left: 16px;
        right: 16px;
        bottom: calc(64px + env(safe-area-inset-bottom, 0px));
        z-index: 12;
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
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
        pointer-events: none;
      }
      #virtual-stick-root.visible #vstick-pad,
      #virtual-stick-root.visible #vstick-actions,
      #virtual-stick-root.visible #vstick-sprint,
      #virtual-stick-root.visible #vstick-jump {
        pointer-events: auto;
      }
      #vstick-pad {
        position: relative;
        width: 92px;
        height: 92px;
        border-radius: 50%;
        background: radial-gradient(circle at 50% 50%, rgba(26, 20, 15, 0.50) 0%, rgba(14, 10, 8, 0.78) 76%);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 1.3px solid rgba(212, 175, 106, 0.62);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45), inset 0 0 12px rgba(212, 175, 106, 0.12);
        touch-action: none;
        cursor: grab;
      }
      #vstick-pad::before {
        content: "✦";
        position: absolute;
        top: 3px;
        left: 50%;
        transform: translateX(-50%);
        font-size: 9px;
        color: rgba(254, 240, 138, 0.68);
        pointer-events: none;
      }
      #vstick-pad::after {
        content: "";
        position: absolute;
        inset: 14px;
        border-radius: 50%;
        border: 1px dashed rgba(212, 163, 89, 0.36);
        pointer-events: none;
      }
      #vstick-pad.dragging {
        border-color: #fef08a;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6), 0 0 18px rgba(250, 204, 21, 0.34);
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
        background: radial-gradient(circle at 34% 30%, #fef08a 0%, #d99b38 48%, #7c2d12 88%, #3b1408 100%);
        border: 1.8px solid #fef3c7;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.62), inset 0 -3px 5px rgba(60, 18, 8, 0.55);
        pointer-events: none;
        transition: transform 0.1s ease-out;
      }
      #vstick-pad.dragging #vstick-knob {
        transition: none;
      }
      #vstick-actions {
        display: flex;
        flex-direction: row;
        align-items: flex-end;
        gap: 10px;
        pointer-events: none;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
      }
      #vstick-sprint, #vstick-jump {
        appearance: none;
        border-radius: 50%;
        font-family: "STKaiti", "Kaiti SC", "PingFang SC", serif;
        font-weight: 700;
        cursor: pointer;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        box-shadow: 0 5px 14px rgba(0, 0, 0, 0.5);
      }
      #vstick-sprint {
        width: 42px;
        height: 42px;
        font-size: 13px;
        background: linear-gradient(160deg, rgba(110, 56, 16, 0.86) 0%, rgba(42, 19, 7, 0.92) 100%);
        border: 1.4px solid rgba(232, 197, 116, 0.72);
        color: #fef3c7;
      }
      #vstick-sprint.active {
        background: linear-gradient(160deg, #d97706 0%, #78350f 100%);
        border-color: #fef08a;
        color: #fffbeb;
      }
      #vstick-jump {
        width: 50px;
        height: 50px;
        font-size: 15px;
        background: linear-gradient(160deg, rgba(16, 108, 146, 0.88) 0%, rgba(10, 42, 68, 0.94) 100%);
        border: 1.5px solid rgba(147, 197, 253, 0.78);
        color: #f0f9ff;
      }
      #vstick-jump:active {
        background: linear-gradient(160deg, #38bdf8 0%, #1d4ed8 100%);
        border-color: #fef08a;
      }
      @media (max-width: 640px) {
        #virtual-stick-root {
          left: 14px;
          right: 14px;
          bottom: calc(76px + env(safe-area-inset-bottom, 0px));
        }
        #vstick-actions {
          gap: 8px;
        }
        #vstick-pad {
          width: 78px;
          height: 78px;
        }
        #vstick-knob {
          width: 34px;
          height: 34px;
          margin-left: -17px;
          margin-top: -17px;
        }
        #vstick-sprint {
          width: 38px;
          height: 38px;
          font-size: 12px;
        }
        #vstick-jump {
          width: 46px;
          height: 46px;
          font-size: 14px;
        }
      }
    </style>
    <div id="vstick-pad" aria-label="漫游摇杆">
      <div id="vstick-knob"></div>
    </div>
    <div id="vstick-actions">
      <button id="vstick-sprint" type="button" title="按住或切换疾行">疾</button>
      <button id="vstick-jump" type="button" title="腾空跳跃 (Space)">跃</button>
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
    const padSpan = Number(rect.width || pad.clientWidth || 98);
    const maxR = Math.max(24, Math.min(MAX_RADIUS, padSpan * 0.34));
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const deadzone = maxR * 0.14;
    const clamped = Math.min(maxR, dist);
    const ux = dist > 0.001 ? dx / dist : 0;
    const uy = dist > 0.001 ? dy / dist : 0;
    const kx = ux * clamped;
    const ky = uy * clamped;
    knob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
    if (dist <= deadzone) {
      stickX = 0;
      stickZ = 0;
      return;
    }
    const activeRatio = Math.min(1, (clamped - deadzone) / Math.max(1, maxR - deadzone));
    stickX = Math.max(-1, Math.min(1, ux * activeRatio));
    stickZ = Math.max(-1, Math.min(1, uy * activeRatio));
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
    if (!ev?.touches || ev.touches.length === 0) {
      resetStick();
      return;
    }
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
