#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D depth;
uniform float halfWidth;
flat in vec3 a, b;
out vec4 outMask;
void main(){
  vec2 p=gl_FragCoord.xy;
  vec2 delta=b.xy-a.xy;
  float t=clamp(dot(p-a.xy,delta)/max(1.e-8,dot(delta,delta)),0.,1.);
  vec3 q=mix(a,b,t);
  float coverage=clamp(halfWidth+.5-length(p-q.xy),0.,1.);
  if(coverage<=0.||q.z<0.||q.z>=texelFetch(depth,ivec2(p),0).r)discard;
  outMask=vec4(0.,coverage,0.,0.);
}
