/**
 * 言灵大陆 · 原生主机级左下角半透触控虚拟摇杆 + 疾风冲刺按钮 (`web-shell/virtual-stick.js`)
 *
 * 仅在 `stageMode === "town"` 大世界漫游态自动平滑显现，在标题序幕、剑印战斗或图鉴浮窗态自动隐藏，
 * 同时支持触屏拇指拖拽与鼠标拖拽连续模拟输入 (`[-1, 1]`)，与键盘 `WASD` 及 3D 点地寻路无缝共存。
 */

export function createVirtualStickController(stageWrap) {
  const root = document.createElement("div");
  root.id = "virtual-stick-root";
  root.innerHTML = `
    <style>
      #virtual-stick-root {
        position: absolute;
        left: 16px;
        bottom: 54px;
        z-index: 9;
        display: flex;
        align-items: flex-end;
        gap: 10px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.2s ease;
        user-select: none;
        -webkit-user-select: none;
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
        background: radial-gradient(circle, rgba(24, 17, 12, 0.42) 0%, rgba(16, 11, 8, 0.72) 100%);
        border: 1.6px solid rgba(212, 163, 89, 0.62);
        box-shadow: 0 8px 22px rgba(0, 0, 0, 0.38), inset 0 0 12px rgba(253, 224, 71, 0.12);
        touch-action: none;
        cursor: grab;
      }
      #vstick-pad::after {
        content: "";
        position: absolute;
        inset: 14px;
        border-radius: 50%;
        border: 1px dashed rgba(212, 163, 89, 0.26);
        pointer-events: none;
      }
      #vstick-knob {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 38px;
        height: 38px;
        margin-left: -19px;
        margin-top: -19px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #fef08a 0%, #c89d46 58%, #78350f 100%);
        border: 1.5px solid #fef9c3;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
        pointer-events: none;
        transition: transform 0.05s linear;
      }
      #vstick-sprint {
        appearance: none;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        background: rgba(20, 48, 34, 0.78);
        border: 1.5px solid rgba(110, 231, 183, 0.72);
        color: #ecfdf5;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        touch-action: none;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.42);
      }
      #vstick-sprint.active {
        background: rgba(5, 150, 105, 0.92);
        border-color: #fef08a;
        color: #fef9c3;
      }
      @media (max-width: 480px) {
        #virtual-stick-root {
          left: 12px;
          bottom: 50px;
        }
        #vstick-pad {
          width: 84px;
          height: 84px;
        }
      }
    </style>
    <div id="vstick-pad" aria-label="漫游摇杆">
      <div id="vstick-knob"></div>
    </div>
    <button id="vstick-sprint" type="button" title="按住或切换疾行">⚡疾</button>
  `;
  stageWrap.appendChild(root);

  const pad = root.querySelector("#vstick-pad");
  const knob = root.querySelector("#vstick-knob");
  const sprintBtn = root.querySelector("#vstick-sprint");

  let activePointerId = null;
  let stickX = 0;
  let stickZ = 0;
  let sprintLatched = false;
  let sprintHeld = false;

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
    stickX = 0;
    stickZ = 0;
    knob.style.transform = "translate(0px, 0px)";
  }

  pad.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    activePointerId = ev.pointerId;
    pad.setPointerCapture?.(ev.pointerId);
    updateKnobFromClient(ev.clientX, ev.clientY);
  });

  pad.addEventListener("pointermove", (ev) => {
    if (activePointerId === null || ev.pointerId !== activePointerId) return;
    ev.preventDefault();
    ev.stopPropagation();
    updateKnobFromClient(ev.clientX, ev.clientY);
  });

  const endPad = (ev) => {
    if (activePointerId === null) return;
    if (ev && ev.pointerId !== undefined && ev.pointerId !== activePointerId) return;
    resetStick();
  };
  pad.addEventListener("pointerup", endPad);
  pad.addEventListener("pointercancel", endPad);
  window.addEventListener("blur", resetStick);

  sprintBtn.addEventListener("pointerdown", (ev) => {
    ev.stopPropagation();
    sprintHeld = true;
    sprintLatched = !sprintLatched;
    sprintBtn.classList.toggle("active", sprintLatched || sprintHeld);
  });
  const endSprint = () => {
    sprintHeld = false;
    sprintBtn.classList.toggle("active", sprintLatched);
  };
  sprintBtn.addEventListener("pointerup", endSprint);
  sprintBtn.addEventListener("pointercancel", endSprint);

  return {
    setVisible(show) {
      root.classList.toggle("visible", Boolean(show));
      if (!show && activePointerId !== null) {
        resetStick();
      }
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
