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
        background: radial-gradient(circle at 50% 50%, rgba(28, 22, 17, 0.56) 0%, rgba(16, 12, 9, 0.84) 76%);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 1.5px solid rgba(212, 175, 106, 0.65);
        box-shadow: 0 8px 22px rgba(0, 0, 0, 0.48), inset 0 0 14px rgba(212, 175, 106, 0.14);
        touch-action: none;
        cursor: grab;
      }
      #vstick-pad::before {
        content: "✦";
        position: absolute;
        top: 3px;
        left: 50%;
        transform: translateX(-50%);
        font-size: 10px;
        color: rgba(254, 240, 138, 0.72);
        pointer-events: none;
      }
      #vstick-pad::after {
        content: "";
        position: absolute;
        inset: 14px;
        border-radius: 50%;
        border: 1.2px dashed rgba(212, 163, 89, 0.42);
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
        width: 42px;
        height: 42px;
        margin-left: -21px;
        margin-top: -21px;
        border-radius: 50%;
        background: radial-gradient(circle at 34% 30%, #fef08a 0%, #d99b38 48%, #7c2d12 88%, #3b1408 100%);
        border: 2px solid #fef3c7;
        box-shadow: 0 5px 14px rgba(0, 0, 0, 0.65), inset 0 -3px 6px rgba(60, 18, 8, 0.6);
        pointer-events: none;
        transition: transform 0.1s ease-out;
      }
      #vstick-pad.dragging #vstick-knob {
        transition: none;
      }
      .vstick-btn-col {
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      #vstick-sprint, #vstick-jump {
        appearance: none;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        font-family: "STKaiti", "Kaiti SC", "PingFang SC", serif;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        box-shadow: 0 5px 14px rgba(0, 0, 0, 0.5);
      }
      #vstick-sprint {
        background: linear-gradient(160deg, rgba(130, 62, 14, 0.92) 0%, rgba(52, 22, 6, 0.95) 100%);
        border: 1.5px solid rgba(232, 197, 116, 0.78);
        color: #fef3c7;
      }
      #vstick-sprint.active {
        background: linear-gradient(160deg, #d97706 0%, #78350f 100%);
        border-color: #fef08a;
        color: #fffbeb;
      }
      #vstick-jump {
        background: linear-gradient(160deg, rgba(16, 118, 158, 0.9) 0%, rgba(12, 46, 74, 0.95) 100%);
        border: 1.5px solid rgba(147, 197, 253, 0.82);
        color: #f0f9ff;
      }
      #vstick-jump:active {
        background: linear-gradient(160deg, #38bdf8 0%, #1d4ed8 100%);
        border-color: #fef08a;
      }
      @media (max-width: 640px) {
        #virtual-stick-root {
          left: 10px;
          bottom: calc(106px + env(safe-area-inset-bottom, 0px));
          gap: 6px;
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
        .vstick-btn-col {
          gap: 6px;
        }
        #vstick-sprint, #vstick-jump {
          width: 38px;
          height: 38px;
          font-size: 11px;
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
    const padSpan = Number(rect.width || pad.clientWidth || 98);
    const maxR = Math.max(24, Math.min(MAX_RADIUS, padSpan * 0.34));
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const ux = dist > 0.001 ? dx / dist : 0;
    const uy = dist > 0.001 ? dy / dist : 0;
    const kx = ux * clamped;
    const ky = uy * clamped;
    knob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
    stickX = Math.max(-1, Math.min(1, kx / maxR));
    stickZ = Math.max(-1, Math.min(1, ky / maxR));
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
