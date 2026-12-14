"""Build local import fixtures with Blender, no downloaded meshes required."""

from pathlib import Path
import bpy, sys

root = Path(sys.argv[-1]).resolve()
root.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cube_add(location=(1, 0, 0))
block = bpy.context.object
block.scale = (1, 1, 1.6)
block.rotation_euler.z = 0.37
bpy.ops.mesh.primitive_uv_sphere_add(location=(-1, 0, 0))
for index, obj in enumerate(bpy.context.scene.objects):
    m = bpy.data.materials.new(name="Paint " + str(index))
    m.diffuse_color = ((0.9, 0.18, 0.05, 1), (0.03, 0.55, 0.8, 1))[index]
    obj.data.materials.append(m)
for ext, fmt in [("glb", "GLB"), ("gltf", "GLTF_SEPARATE")]:
    bpy.ops.export_scene.gltf(filepath=str(root / ("fixture." + ext)), export_format=fmt)
bpy.ops.export_scene.fbx(filepath=str(root / "fixture.fbx"))
bpy.ops.wm.obj_export(filepath=str(root / "fixture.obj"))
