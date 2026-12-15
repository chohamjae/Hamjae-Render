// A seed is reliable if it continues on both sides of a horizontal,
// vertical or diagonal tangent. Do not blur the AO or shadow channels.
uniform float cleanStrength;
uniform bool aa;
vec2 seed(vec2 d) { return texture(masks,uv+px*d).rg; }
void main() {
  vec4 raw=texture(masks,uv);
  vec2 a=seed(vec2(-1,1)), b=seed(vec2(0,1)), c=seed(vec2(1,1));
  vec2 d=seed(vec2(-1,0)), e=raw.rg, f=seed(vec2(1,0));
  vec2 g=seed(vec2(-1,-1)), h=seed(vec2(0,-1)), i=seed(vec2(1,-1));
  vec2 x0=max(d,max(a,g)), x1=max(f,max(c,i));
  vec2 y0=max(b,max(a,c)), y1=max(h,max(g,i));
  vec2 chain=max(min(x0,x1),min(y0,y1));
  vec2 along=max(min(d,f),min(b,h));
  vec2 sides=b+d+f+h, corners=a+c+g+i;
  vec2 density=(sides+corners+e)/9.;
  vec2 junction=max(along,max(min(a,i),min(c,g)));
  vec2 continuity=smoothstep(vec2(.1),vec2(.82),max(chain,junction));
  vec2 keep=mix(vec2(.035),vec2(1.),continuity);
  // Suppress dense, unresolved hatches. Preserve long single-pixel strokes.
  keep*=1.-.66*smoothstep(vec2(.45),vec2(.95),density);
  vec2 stroke=e*keep;
  if(aa) {
    vec2 tangent=chain;
    vec2 coverage=(e*4.+sides*1.45+corners*.52)/8.;
    stroke=mix(stroke,coverage*keep,.64);
    stroke=max(stroke,(1.-e)*tangent*min(vec2(.22),.085*sides+.028*corners));
    // Only bridge an isolated gap with aligned neighbours and a quiet surround.
    stroke=max(stroke,.58*junction*(1.-e)*(1.-smoothstep(vec2(2.),vec2(4.),sides+corners)));
  }
  result=vec4(mix(e,clamp(stroke,0.,1.),cleanStrength),raw.ba);
}
