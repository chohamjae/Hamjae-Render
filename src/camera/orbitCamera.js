// 오비트 카메라. 대상 주변을 회전하고 거리를 조절한다.
import { lookAt } from "../math/mat4.js";

const PITCH_MIN = 0.05;
const PITCH_MAX = 1.5;
const DIST_MIN = 4;
const DIST_MAX = 120;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function createOrbitCamera(initial) {
  const init = initial || {};
  const state = {
    yaw: init.yaw ?? 0.6,
    pitch: init.pitch ?? 0.45,
    distance: init.distance ?? 32,
    target: [...(init.target ?? [0, 2, 0])]
  };

  function eye() {
    const cp = Math.cos(state.pitch);
    return [
      state.target[0] + state.distance * cp * Math.sin(state.yaw),
      state.target[1] + state.distance * Math.sin(state.pitch),
      state.target[2] + state.distance * cp * Math.cos(state.yaw)
    ];
  }

  return {
    state,
    eye,
    rotate(dx, dy) {
      state.yaw -= dx * 0.005;
      state.pitch = clamp(state.pitch + dy * 0.005, init.pitchMin ?? PITCH_MIN, init.pitchMax ?? PITCH_MAX);
    },
    zoom(deltaY) {
      state.distance = clamp(state.distance * Math.exp(deltaY * 0.001), init.distanceMin ?? DIST_MIN, init.distanceMax ?? DIST_MAX);
    },
    viewMatrix() {
      return lookAt(eye(), state.target, [0, 1, 0]);
    },
    snapshot() {
      return {
        yaw: round(state.yaw),
        pitch: round(state.pitch),
        distance: round(state.distance),
        target: state.target.map(round)
      };
    }
  };
}

function round(v) {
  return Math.round(v * 1e5) / 1e5;
}
