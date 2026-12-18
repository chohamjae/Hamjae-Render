uniform vec3 sunColor, sky, horizon, fogColor, tint, ink, fineInk, ambientColor;
uniform float power, ambient, bounce, darkness, haze, mist, fogStart, glowPower, bloom, flare, steps;
uniform float outerWidth, innerWidth, outerAlpha, innerAlpha;
uniform float ev, contrast, saturation, brightness, gamma, temperature, tone, dotSpacing;
uniform bool paper, transparent, solid, compare, monochrome, hasStrokes;
uniform int view, lampCount, lineStyle, ss;
uniform vec4 layer[16],lampPos[8],lampRgb[8],lampAxis[8];
uniform vec2 sunUV;
uniform float sunVisible;
vec3 blend(vec3 b,vec3 a,int mode){
  if(mode==1)return b*a;
  if(mode==2)return 1.-(1.-b)*(1.-a);
  if(mode==3)return mix(2.*b*a,1.-2.*(1.-b)*(1.-a),step(.5,b));
  if(mode==4){
    vec3 w=mix(((16.*b-12.)*b+4.)*b,sqrt(max(b,vec3(0.))),step(.25,b));
    return mix(b-(1.-2.*a)*b*(1.-b),b+(2.*a-1.)*(w-b),step(.5,a));
  }
  if(mode==5)return mix(2.*b*a,1.-2.*(1.-b)*(1.-a),step(.5,a));
  if(mode==6)return b+a;
  if(mode==7)return min(b,a);
  if(mode==8)return max(b,a);
  return a;
}
vec4 over(vec4 b,vec4 a,int mode){
  float alpha=a.a+b.a*(1.-a.a);
  vec3 col=mix(a.rgb,blend(b.rgb,a.rgb,mode),b.a);
  return vec4((a.a*col+b.rgb*b.a*(1.-a.a))/max(.00001,alpha),alpha);
}
vec2 lines(vec2 seed){
  if(lineStyle==4)return vec2(0.);
  vec2 w=max(vec2(outerWidth,innerWidth),vec2(1.))*float(ss);
  if(lineStyle==3)w.y=0.;
  vec2 edge=lineStyle==3?vec2(seed.x,0.):seed;
  for(int i=1;i<=7;i++){
    if(max(w.x,w.y)<=float(2*i-1))break;
    for(int j=-i;j<=i;j++){
      vec2 d=vec2(i,j);
      vec2 a=max(texture(masks,uv+d*px).rg,texture(masks,uv-d*px).rg);
      vec2 b=max(texture(masks,uv+d.yx*px).rg,texture(masks,uv-d.yx*px).rg);
      edge=max(edge,max(a,b)*clamp(w*.5+.5-length(d),0.,1.));
    }
  }
  if(hasStrokes)edge.x=max(edge.x,texture(sourceInk,uv).g);
  return edge;
}
vec3 grade(vec3 c){
  c*=exp2(ev)*vec3(1.+temperature*.17,1.+abs(temperature)*.016,1.-temperature*.2);
  c=mix(vec3(luma(c)),c,monochrome?0.:saturation);
  c=(c-.5)*contrast+.5+brightness;
  c=pow(max(c,vec3(0.)),vec3(1./gamma));
  // Soft shoulder rather than clipping the sunlit side of buildings.
  c=min(c,.86)+.14*(1.-exp(-max(c-.86,vec3(0.))/.14));
  if(tone>0.){
    vec2 q=mat2(.866,.5,-.5,.866)*gl_FragCoord.xy/dotSpacing;
    float v=luma(c);
    float d=length(fract(q)-.5);
    float r=sqrt(sat(1.-v)*.33);
    float pattern=smoothstep(r-.5/dotSpacing,r+.5/dotSpacing,d);
    c=mix(c,vec3(pattern*smoothstep(.0,.24,v)),tone);
  }
  return c;
}
vec3 swatch(float id){
  return fract(id*vec3(.618034,.37489,.77821))*.82+.13;
}
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float cloud(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
  if(lens==2 && length(lensXY(uv))>1.){result=vec4(0.);return;}
  float d=texture(depth,uv).r, hit=float(d<1.);
  vec3 p=world(uv,d), ray=ortho?forward:safeNorm(p-eye);
  vec4 nm=texture(normals,uv),id=round(texture(ids,uv)*255.);
  vec3 n=safeNorm(nm.xyz*2.-1.), a=texture(albedo,uv).rgb;
  vec4 info=texture(masks,uv), e=texture(emit,uv);
  vec2 inkMask=vec2(0.);
  if(view==0||view==2||view==3)inkMask=lines(info.rg);
  if(view==2){result=vec4(ink,inkMask.x*outerAlpha);return;}
  if(view==3){result=vec4(fineInk,inkMask.y*innerAlpha);return;}
  float distanceToEye=length(p-eye);
  float diff=max(dot(n,sunDir),0.);
  if(steps>1.)diff=floor(diff*(steps-1.)+.5)/(steps-1.);
  float shine=mix(160.,6.,nm.a);
  float spec=pow(max(0.,dot(n,safeNorm(sunDir-ray))),shine)*power*step(.001,diff);
  vec3 highlights=sunColor*spec*(1.-info.a*darkness);
  vec3 direct=diff*sunColor*power;
  for(int i=0;i<8;i++){
    if(i>=lampCount)break;
    vec3 delta=lampPos[i].xyz-p;
    vec3 axis=safeNorm(delta);
    float strength=pow(sat(1.-length(delta)/lampPos[i].w),2.)*lampRgb[i].w;
    if(lampAxis[i].w>-.99)strength*=smoothstep(lampAxis[i].w,mix(lampAxis[i].w,1.,.42),dot(-axis,lampAxis[i].xyz));
    vec3 col=lampRgb[i].rgb*strength;
    direct+=col*max(0.,dot(n,axis));
    highlights+=col*pow(max(0.,dot(n,safeNorm(axis-ray))),shine);
  }
  vec3 indirect=ambient*mix(ambientColor,sky*.24+ambientColor*.86,.5+.5*n.y)+bounce*vec3(1.,.81,.68)*(.5-.5*n.y);
  float fresnel=pow(1.-sat(dot(n,-ray)),4.);
  highlights+=mix(horizon,sky,sat(reflect(ray,n).y))*(.1+fresnel*.9);
  vec3 atmos=mix(horizon,sky,smoothstep(-.13,.62,ray.y));
  if(hit==0. && ray.y>0. && !solid){
    vec2 coord=ray.xz/(.08+ray.y)*1.28;
    float field=cloud(coord)*.55+cloud(coord*2.3)*.25+cloud(coord*4.7)*.14+cloud(coord*10.1)*.06;
    atmos=mix(atmos,mix(horizon,sunColor,.4),.6*smoothstep(.49,.69,field)*smoothstep(0.,.16,ray.y)*luma(horizon));
  }
  float sun=max(dot(ray,sunDir),0.);
  atmos+=sunColor*power*(.19*pow(sun,14.)+.75*pow(sun,1200.));
  vec3 halo=texture(blurTex,uv).rgb*bloom;
  if(flare>0. && sunVisible>0. && texture(depth,clamp(sunUV,.0,1.)).r>=1.){
    vec2 q=(uv-sunUV)*vec2(px.y/px.x,1.);
    halo+=sunColor*flare*(exp(-length(q)*9.)+.25*exp(-abs(q.y)*180.-abs(q.x)*6.)+
      .075*(1.-smoothstep(.044,.052,length(uv-.5+.6*(sunUV-.5)))));
  }
  float fog=1.-exp(-max(0.,distanceToEye-fogStart)*(haze+mist*exp(-max(p.y,0.)*.22)));
  vec4 pass[17];
  pass[1]=vec4(a,hit);
  pass[2]=vec4(ink,inkMask.x*outerAlpha);
  pass[3]=vec4(fineInk,inkMask.y*innerAlpha);
  pass[4]=vec4(mix(vec3(1.),tint,info.a*darkness),hit);
  pass[5]=vec4(a*direct,hit);
  pass[6]=vec4(indirect,hit);
  pass[7]=vec4(vec3(1.-info.b),hit);
  pass[8]=vec4(highlights*e.a,hit);
  pass[9]=vec4(e.rgb*glowPower*4.,hit);
  pass[10]=vec4(halo,max(max(halo.r,halo.g),halo.b)>0.?1.:0.);
  pass[11]=vec4(fogColor,hit*fog);
  pass[12]=vec4(vec3(sat(linearZ(d)/farZ)),hit);
  pass[13]=vec4(nm.rgb,hit);
  pass[14]=vec4(swatch(id.x+256.*id.y),hit);
  pass[15]=vec4(swatch(id.z+256.*mod(id.w,128.)),hit);
  pass[16]=paper?vec4(1.):vec4(solid?horizon:atmos,1.-hit);
  if(view>0){result=pass[view];return;}
  vec4 c=vec4(0.);
  for(int i=0;i<16;i++){
    int k=int(layer[i].x);
    if(layer[i].y==0. || (k==16 && transparent))continue;
    vec4 v=pass[k];
    v.a*=layer[i].y;
    if(k==10 && c.a<1.){
      float strength=max(max(v.r,v.g),v.b);
      v.a*=sat(strength);
      v.rgb/=max(strength,.001);
    }
    c=over(c,v,int(layer[i].z));
  }
  c.rgb=grade(c.rgb);
  if(compare&&uv.x<.5)c=vec4(mix(horizon,a,hit),max(hit,float(!transparent)));
  result=c;
}
