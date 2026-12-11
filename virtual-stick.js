/**
 * 言灵大陆 · 手绘古铜星盘罗盘虚拟摇杆 + 古铜绯红「疾」与翡翠青玉「跃」双宝珠 (`web-shell/virtual-stick.js`)
 *
 * 仅在 `stageMode === "town"` 且无底部对话抽屉遮挡时平滑显现：
 * 1. `#vstick-pad` 挂载手绘古铜八芒罗盘 (`./ui-stick-compass.png`) 与琥珀赤金球钮；
 * 2. `#vstick-sprint` (`疾`) 与 `#vstick-jump` (`跃`) 采用古铜金圈镶嵌绯红/青玉立体宝珠，严格保持零 HUD 遮挡边界；
 * 3. 支持多点触控拇指连续拖拽（PointerEvent + TouchEvent 双通道兜底，滑出圆盘外仍持续跟随），与镜头旋转及键盘无缝共存。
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
        background:
          url("./ui-stick-compass.png") center / 106% 106% no-repeat,
          radial-gradient(circle at 50% 50%, rgba(28, 21, 14, 0.72) 0%, rgba(14, 10, 8, 0.90) 78%);
        border: 1.5px solid rgba(218, 179, 102, 0.84);
        box-shadow:
          0 8px 22px rgba(0, 0, 0, 0.56),
          inset 0 0 10px rgba(254, 240, 138, 0.16);
        touch-action: none;
        cursor: grab;
      }
      #vstick-pad.dragging {
        border-color: #fef08a;
        box-shadow:
          0 8px 24px rgba(0, 0, 0, 0.64),
          0 0 18px rgba(250, 204, 21, 0.36),
          inset 0 0 12px rgba(254, 240, 138, 0.24);
      }
      #vstick-knob {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 36px;
        height: 36px;
        margin-left: -18px;
        margin-top: -18px;
        border-radius: 50%;
        background: radial-gradient(
          circle at 34% 28%,
          #fffbeb 0%,
          #fde68a 24%,
          #d9822b 56%,
          #7f1d1d 86%,
          #2b1008 100%
        );
        border: 1.8px solid #f6d58e;
        box-shadow:
          0 4px 12px rgba(0, 0, 0, 0.68),
          inset 0 1px 2px rgba(255, 251, 235, 0.55),
          inset 0 -3px 6px rgba(45, 12, 6, 0.65);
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
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        font-family: "STKaiti", "Kaiti SC", "PingFang SC", serif;
        font-weight: 700;
        text-shadow: 0 1px 3px rgba(10, 6, 4, 0.88);
        cursor: pointer;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
      }
      #vstick-sprint {
        width: 42px;
        height: 42px;
        font-size: 14px;
        background: radial-gradient(
          circle at 34% 26%,
          #fde68a 0%,
          #c26a1b 42%,
          #6b1d14 80%,
          #2a0d08 100%
        );
        border: 2px solid #d6b265;
        color: #fff8eb;
        box-shadow:
          0 6px 15px rgba(0, 0, 0, 0.58),
          inset 0 0 0 1.4px rgba(254, 243, 199, 0.26),
          inset 0 -4px 7px rgba(28, 10, 6, 0.72);
      }
      #vstick-sprint.active {
        background: radial-gradient(
          circle at 34% 26%,
          #fffbeb 0%,
          #f97316 34%,
          #b91c1c 74%,
          #450a0a 100%
        );
        border-color: #fef08a;
        color: #fffbeb;
        box-shadow:
          0 6px 18px rgba(0, 0, 0, 0.62),
          0 0 14px rgba(239, 68, 68, 0.42),
          inset 0 0 0 1.5px rgba(254, 240, 138, 0.45);
      }
      #vstick-jump {
        width: 50px;
        height: 50px;
        font-size: 16px;
        background: radial-gradient(
          circle at 34% 26%,
          #d1fae5 0%,
          #34d399 34%,
          #047857 74%,
          #042f2e 100%
        );
        border: 2.2px solid #d8b56a;
        color: #f0fdf4;
        box-shadow:
          0 6px 16px rgba(0, 0, 0, 0.6),
          inset 0 0 0 1.5px rgba(254, 243, 199, 0.28),
          inset 0 -4px 8px rgba(4, 34, 26, 0.75);
      }
      #vstick-jump:active {
        background: radial-gradient(
          circle at 34% 26%,
          #ecfdf5 0%,
          #6ee7b7 38%,
          #059669 76%,
          #064e3b 100%
        );
        border-color: #fef08a;
        box-shadow:
          0 6px 18px rgba(0, 0, 0, 0.62),
          0 0 15px rgba(52, 211, 153, 0.45),
          inset 0 0 0 1.5px rgba(254, 240, 138, 0.48);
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
          width: 30px;
          height: 30px;
          margin-left: -15px;
          margin-top: -15px;
        }
        #vstick-sprint {
          width: 38px;
          height: 38px;
          font-size: 13px;
        }
        #vstick-jump {
          width: 46px;
          height: 46px;
          font-size: 15px;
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
