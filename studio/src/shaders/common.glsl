#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 uv;
out vec4 result;
uniform sampler2D albedo, normals, ids, emit, depth, shadow, sourceInk, masks, blurTex, beauty;
uniform mat4 invVP, sunVP;
uniform mat4 cameraWorld;
uniform vec3 eye, sunDir, forward;
uniform float farZ, nearZ, radius;
uniform bool ortho;
vec3 world(vec2 q,float d){
  if(lens!=0)return eye+mat3(cameraWorld)*lensRay(q)*mix(nearZ,farZ,d);
  vec4 p=invVP*vec4(vec3(q,d)*2.-1.,1.);
  return p.xyz/p.w;
}
float linearZ(float d){
  if(ortho||lens!=0)return mix(nearZ,farZ,d);
  return nearZ*farZ/(farZ-d*(farZ-nearZ));
}
vec3 face(vec2 q){return normalize(texture(normals,q).xyz*2.-1.);}
vec3 safeNorm(vec3 v){return v*inversesqrt(max(dot(v,v),1.e-12));}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float sat(float v){return clamp(v,0.,1.);}
