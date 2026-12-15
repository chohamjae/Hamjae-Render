#version 300 es
precision highp float;
in vec3 N;
in vec2 st;
flat in vec4 base, tag, glow, params;
uniform sampler2D paint;
uniform bool shadowPass;
layout(location=0) out vec4 albedo;
layout(location=1) out vec4 normal;
layout(location=2) out vec4 ids;
layout(location=3) out vec4 emission;
void main(){
  if (params.y>0. && (gl_FrontFacing==(params.w<0.))) discard;
  vec4 tex=texture(paint,st)*base;
  if(tex.a<.01 || (shadowPass && tex.a<.5))discard;
  // Screen-door coverage preserves the layers behind cutouts without sorting.
  if(tex.a<.999){
    const int bayer[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
    ivec2 xy=ivec2(gl_FragCoord.xy)%4;
    if(tex.a<(float(bayer[xy.y*4+xy.x])+.5)/16.)discard;
  }
  albedo=vec4(tex.rgb,1.);
  normal=vec4(normalize(N)*((gl_FrontFacing==(params.w>0.))?.5:-.5)+.5,params.x);
  ids=tag; emission=glow;
}
