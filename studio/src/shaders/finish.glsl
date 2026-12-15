uniform float focus, aperture;
uniform bool aa;
uniform int ss,view;
vec4 sampleAt(vec2 q){
 vec4 v=texture(beauty,q);
 return vec4(v.rgb*v.a,v.a);
}
void main(){
 vec4 c=sampleAt(uv);
 if(ss==2){
   // Resolve premultiplied samples, keeping categorical/data passes unfiltered.
   if(view>=12 && view<=15){
     result=texelFetch(beauty,ivec2(gl_FragCoord.xy)*2+ivec2(1,0),0);
     return;
   }
   vec2 d=px*.5;
   c=(sampleAt(uv+d)+sampleAt(uv-d)+sampleAt(uv+vec2(d.x,-d.y))+sampleAt(uv+vec2(-d.x,d.y)))*.25;
 }else if(aa){
  vec4 t=sampleAt(uv+vec2(0,px.y)),b=sampleAt(uv-vec2(0,px.y));
  vec4 r=sampleAt(uv+vec2(px.x,0)),l=sampleAt(uv-vec2(px.x,0));
  vec2 g=vec2(luma(r.rgb-l.rgb)+r.a-l.a,luma(t.rgb-b.rgb)+t.a-b.a);
  if(dot(g,g)>.003){
   vec2 dir=normalize(vec2(g.y,-g.x))*px*.62;
   c=mix(c,(sampleAt(uv+dir)+sampleAt(uv-dir))*.5,.64);
  }
 }
 if(aperture>0.){
  float z=linearZ(texture(depth,uv).r),rad=aperture*sat(abs(focus-z)/max(z,.001));
  vec2 axis=vec2(.866,.5);
  if(rad>.35){
   for(int i=1;i<=20;i++){
    axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
    c+=sampleAt(uv+axis*px*rad*float(ss)*sqrt(float(i)/20.));
   }
   c/=21.;
  }
 }
 result=vec4(c.rgb/max(c.a,.0001),c.a);
}
