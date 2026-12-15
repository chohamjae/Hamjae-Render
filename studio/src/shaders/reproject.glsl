uniform sampler2D albedo, normals, ids, emit, depth, sourceInk;
uniform bool inkOnly;
uniform float nearZ, farZ;
uniform mat4 cameraWorld;
in vec2 uv;
layout(location=0) out vec4 o0;
layout(location=1) out vec4 o1;
layout(location=2) out vec4 o2;
layout(location=3) out vec4 o3;
void main(){
  vec3 r=lensRay(uv),a=abs(r);
  float peak=max(a.x,max(a.y,a.z));
  int tile;
  vec2 q;
  if(a.z>=max(a.x,a.y)){
    tile=r.z<0.?0:2;
    q=r.z<0.?r.xy:vec2(-r.x,r.y);
  }else if(a.x>=a.y){
    tile=r.x>0.?1:3;
    q=vec2(r.x>0.?r.z:-r.z,r.y);
  }else{
    tile=r.y>0.?4:5;
    q=vec2(r.x,r.y>0.?r.z:-r.z);
  }
  vec2 t=vec2(tile%3,tile/3);
  vec2 st=(t+clamp(.5+.5*q/peak,.00001,.99999))/vec2(3.,2.);
  float z=texture(depth,st).r;
  float n=nearZ*.56;
  // The stored depth belongs to a cubemap texel centre, not to our ray.
  // Intersect the actual ray with that texel's tangent plane to remove rings.
  vec2 size=vec2(textureSize(depth,0));
  vec2 center=((floor(st*size)+.5)/size*vec2(3.,2.)-t)*2.-1.;
  vec3 axis=tile==0?vec3(center,-1.):tile==1?vec3(1.,center.y,center.x):
            tile==2?vec3(-center.x,center.y,1.):tile==3?vec3(-1.,center.y,-center.x):
            tile==4?vec3(center.x,1.,center.y):vec3(center.x,-1.,-center.y);
  vec3 normal=transpose(mat3(cameraWorld))*(texture(normals,st).rgb*2.-1.);
  float cosA=dot(normal,r);
  float factor=abs(cosA)>.055?dot(normal,axis)/cosA:1./peak;
  float dist=n*farZ/(farZ-z*(farZ-n))*factor;
  bool reject=z>=1. || dist>farZ || dist<nearZ || (lens==2 && length(lensXY(uv))>1.);
  if(reject)discard;
  gl_FragDepth=(dist-nearZ)/(farZ-nearZ);
  o0=inkOnly?texture(sourceInk,st):texture(albedo,st);
  o1=texture(normals,st);o2=texture(ids,st);o3=texture(emit,st);
}
