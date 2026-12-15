// 장면 노드. 로컬 변환(위치, Y축 회전, 스케일)과 중첩된 월드 변환을 관리한다.
// 월드 행렬, 법선 행렬, 거울 반전 여부는 생성 시 한 번 계산해 캐싱한다.
import {
  determinant3,
  multiply,
  normalMatrixFromModel,
  rotationY,
  scaling,
  translation
} from "../math/mat4.js";

export function createNode(options) {
  const {
    name = "",
    parent = null,
    position = [0, 0, 0],
    rotationYAngle = 0,
    scale = [1, 1, 1],
    color = [0.5, 0.5, 0.5]
  } = options || {};

  const local = multiply(
    translation(position[0], position[1], position[2]),
    multiply(rotationY(rotationYAngle), scaling(scale[0], scale[1], scale[2]))
  );
  const world = parent ? multiply(parent.world, local) : local;

  // 특이 행렬이면 여기서 예외가 발생해 노드 생성이 실패한다.
  const normalMatrix = normalMatrixFromModel(world);
  const det = determinant3(world);

  return {
    name,
    parent,
    local,
    world,
    normalMatrix,
    mirrored: det < 0,
    color,
    children: []
  };
}
