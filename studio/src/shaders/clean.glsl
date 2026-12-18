// A seed is reliable if it continues on both sides of a horizontal,
// vertical or diagonal tangent. Do not blur the AO or shadow channels.
uniform float cleanStrength;
uniform bool aa;
vec2 seed(vec2 d) { return texture(masks,uv+px*d).rg; }
vec2 bridge(vec2 pair, vec2 axis, float z) {
  if(max(pair.x,pair.y)==0.)return vec2(0.);
  float left=texture(depth,uv-px*axis).r;
  float right=texture(depth,uv+px*axis).r;
  return z>=min(left,right)?pair:vec2(0.);
}
void main() {
  vec4 raw=texture(masks,uv);
  vec2 a=seed(vec2(-1,1)), b=seed(vec2(0,1)), c=seed(vec2(1,1));
  vec2 d=seed(vec2(-1,0)), e=raw.rg, f=seed(vec2(1,0));
  vec2 g=seed(vec2(-1,-1)), h=seed(vec2(0,-1)), i=seed(vec2(1,-1));
  vec2 x0=max(d,max(a,g)), x1=max(f,max(c,i));
  vec2 y0=max(b,max(a,c)), y1=max(h,max(g,i));
  vec2 chain=max(min(x0,x1),min(y0,y1));
  vec2 sides=b+d+f+h, corners=a+c+g+i;
  vec2 density=(sides+corners+e)/9.;
  vec2 continuity=smoothstep(vec2(.1),vec2(.82),chain);
  // A one-sample hole should not erase the two endpoints flanking it.
  vec2 support=max(max(x0,x1),max(y0,y1));
  vec2 keep=mix(mix(vec2(.035),vec2(.65),support),vec2(1.),continuity);
  // Suppress dense, unresolved hatches. Preserve long single-pixel strokes.
  keep*=1.-.66*smoothstep(vec2(.45),vec2(.95),density);
  vec2 stroke=e*keep;
  if(aa) {
    vec2 tangent=chain;
    vec2 coverage=(e*4.+sides*1.45+corners*.52)/8.;
    stroke=mix(stroke,coverage*keep,.64);
    stroke=max(stroke,(1.-e)*tangent*min(vec2(.22),.085*sides+.028*corners));
  }
  // Bridge one aligned missing sample, never through a closer visible surface.
  // This is separate from antialiasing. Parallel rows have too many neighbours.
  vec2 gap=chain*(1.-e)*(1.-smoothstep(vec2(2.),vec2(4.),sides+corners));
  if(any(greaterThan(gap,vec2(0.))) && texture(ids,uv).a<.5){
    float z=texture(depth,uv).r;
    vec2 straight=max(bridge(min(d,f),vec2(1,0),z),bridge(min(b,h),vec2(0,1),z));
    vec2 diagonal=max(bridge(min(a,i),vec2(1,-1),z),bridge(min(c,g),vec2(1,1),z));
    stroke=max(stroke,.86*gap*max(straight,diagonal));
  }
  result=vec4(mix(e,clamp(stroke,0.,1.),cleanStrength),raw.ba);
}
