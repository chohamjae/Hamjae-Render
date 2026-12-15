uniform int lineStyle;
uniform float ao, softness, threshold, contact;
uniform bool shadowsOn, materialLines, objectLines, rawEdges;
uniform vec2 shadowPixel;
float coverage(vec3 p,vec3 n){
  if(!shadowsOn)return 0.;
  float slope=1.-max(0.,dot(n,sunDir));
  vec4 q=sunVP*vec4(p+n*shadowPixel.x*radius*(.24+1.1*slope),1.);
  vec3 a=q.xyz/q.w*.5+.5;
  if(any(greaterThan(abs(a-.5),vec3(.5))))return 0.;
  vec3 lightN=transpose(inverse(mat3(sunVP)))*n;
  vec2 gradient=abs(lightN.z)>.0001?-lightN.xy/lightN.z:vec2(0.);
  gradient=clamp(gradient,vec2(-3.),vec2(3.));
  float z=a.z-shadowPixel.x*(.08+.21*slope),s=0.;
  if(softness==0.){
    vec2 texel=(floor(a.xy/shadowPixel)+.5)*shadowPixel;
    return step(texture(shadow,a.xy).x,z+dot(gradient,texel-a.xy));
  }
  // Fixed kernel in light space. Bilinear comparison, never interpolate depths.
  vec2 off=shadowPixel*softness;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec2 pcf=(a.xy+vec2(i,j)*off)/shadowPixel-.5;
    vec2 f=fract(pcf),t=(floor(pcf)+.5)*shadowPixel;
    vec2 x=vec2(shadowPixel.x,0.),y=x.yx;
    vec4 samples=vec4(texture(shadow,t).x,texture(shadow,t+x).x,
                      texture(shadow,t+y).x,texture(shadow,t+x+y).x);
    vec2 dz=gradient*shadowPixel;
    vec4 r=step(samples,vec4(z+dot(gradient,t-a.xy))+vec4(0.,dz.x,dz.y,dz.x+dz.y));
    s+=mix(mix(r.x,r.y,f.x),mix(r.z,r.w,f.x),f.y);
  }
  return s/9.;
}
void main(){
  float d=texture(depth,uv).r;
  if(d>=1.){result=vec4(0.);return;}
  vec3 p=world(uv,d), n=face(uv);
  vec4 id=texture(ids,uv);
  float scale=max(.000001,length(world(uv+vec2(px.x,0.),d)-p));
  float outline=0., inside=0., occ=0., closeShade=0.;
  // One seed pixel per boundary. Plane distance avoids horizon and coplanar edges.
  for(int i=0;i<4;i++){
    vec2 delta=(i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1));
    vec2 t=uv+delta*px;
    float sd=texture(depth,t).r;
    if(sd>=1.){outline=1.;continue;}
    vec4 other=texture(ids,t);
    vec3 q=world(t,sd), dif=q-p, m=face(t);
    float h=dot(n,dif)/scale, dist=length(dif)/scale;
    bool front=sd>d || (sd==d && (i==0||i==2));
    bool crossObject=any(notEqual(id.rg,other.rg));
    bool separate=objectLines && crossObject;
    // Overlapping flat objects can alternate ID at each pixel. Their source
    // edges still draw, but alternating IDs must not generate new seams.
    if(lineStyle!=0 && crossObject && abs(h)<.18 && dot(n,m)>.998)continue;
    if(separate || (dist>2.8 && abs(h)>1.15)){
      if(front)outline=1.;
    }else if((dot(n,m)<threshold || (materialLines && any(notEqual(id.ba,other.ba)))) && front)inside=1.;
    if(contact>0. && h>.09 && dist<6.)closeShade=max(closeShade,sat(h/dist-.08)*exp(-dist*.24));
  }
  if(rawEdges)inside=max(inside,texture(sourceInk,uv).r);
  if(id.a>.5){inside=0.;outline=0.;}
  if(ao>0.){
    float range=clamp(radius*.04,scale*5.,scale*35.);
    vec2 axis=vec2(.87,.5);
    for(int i=0;i<16;i++){
      axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
      float k=(float(i)+.5)/16.;
      vec2 t=uv+round(axis*(1.5+k*k*range/scale))*px;
      float sd=texture(depth,t).r;
      if(sd<1.){
        vec3 v=world(t,sd)-p;
        float dist=max(.001*scale,length(v));
        occ+=sat(dot(n,v)/dist-.09)*(1.-smoothstep(.0,range,dist));
      }
    }
  }
  result=vec4(outline,inside*(1.-outline),sat(ao*occ/8.),
              sat(max(coverage(p,n),closeShade*contact)));
}
