#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 nor;
layout(location=2) in vec2 texcoord;
layout(location=3) in mat4 model;
layout(location=7) in vec4 color;
layout(location=8) in vec4 ids;
layout(location=9) in vec4 emission;
layout(location=10) in vec4 surface;
uniform mat4 vp;
uniform bool shadowPass;
out vec3 N;
out vec2 st;
flat out vec4 base, tag, glow, params;
void main(){
  gl_Position=vp*model*vec4(pos,1.);
  N=normalize(transpose(inverse(mat3(model)))*nor);
  st=texcoord; base=color; tag=ids; glow=emission; params=surface;
  if(shadowPass && surface.z<.5) gl_Position=vec4(0.,0.,-2.,1.);
}
