#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in mat4 model;
layout(location=5) in float owner;
uniform mat4 vp;
flat out float ownerId;
out vec3 point;
void main(){
  vec4 q=model*vec4(pos,1.);
  gl_Position=vp*q;
  ownerId=owner;
  point=q.xyz;
}
