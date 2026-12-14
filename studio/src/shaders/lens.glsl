// Directions in the camera basis (forward is -Z). All projection math is
// before shading, so normals, IDs, depth and the pen width survive the warp.
uniform int lens;
uniform float arc;
uniform vec2 px;
vec2 lensXY(vec2 q){
  vec2 size=1./px;
  return (q*2.-1.)*size/(lens==2?min(size.x,size.y):length(size));
}
vec3 lensRay(vec2 q){
  if(lens==1){
    vec2 r=(q-.5)*vec2(arc,arc*px.x/px.y);
    return normalize(vec3(sin(r.x),r.y,-cos(r.x)));
  }
  vec2 r=lensXY(q);
  float d=length(r);
  float a=lens==2?d*1.570796327:2.*asin(clamp(d*sin(arc*.25),0.,1.));
  return vec3(r*sin(a)/max(1.e-6,d),-cos(a));
}
