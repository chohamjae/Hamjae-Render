#version 300 es
precision highp float;
layout(location=0) in vec3 start;
layout(location=1) in vec3 end;
uniform mat4 vp, cameraView;
uniform vec2 size;
uniform int lens;
uniform float nearZ, farZ, arc, halfWidth;
flat out vec3 a, b;

// Inverse of lensRay. Project the segment itself, not a sampled screen mask.
vec3 projectLens(vec3 v){
  float z=max(1.e-7,length(v));
  vec2 q;
  if(lens==1){
    q=vec2(atan(v.x,-v.z),v.y/max(1.e-7,length(v.xz)))*size.x/arc;
  }else{
    float angle=acos(clamp(-v.z/z,-1.,1.));
    float radius=lens==2?angle*min(size.x,size.y)/3.14159265:
                 .5*length(size)*sin(.5*angle)/sin(.25*arc);
    q=radius*v.xy/max(1.e-7,length(v.xy));
  }
  return vec3(size*.5+q,(z-nearZ)/(farZ-nearZ));
}
vec3 screen(vec4 v){
  vec3 ndc=v.xyz/v.w*.5+.5;
  return vec3(ndc.xy*size,ndc.z);
}
void main(){
  gl_Position=vec4(0.,0.,-2.,1.);
  if(lens==0){
    vec4 p=vp*vec4(start,1.),q=vp*vec4(end,1.);
    float d=p.z+p.w,e=q.z+q.w;
    if(max(d,e)<0.)return;
    if(d<0.)p=mix(p,q,d/(d-e));
    if(e<0.)q=mix(q,p,e/(e-d));
    a=screen(p);
    b=screen(q);
  }else{
    float i=float(gl_VertexID/6);
    vec3 p=(cameraView*vec4(start,1.)).xyz,q=(cameraView*vec4(end,1.)).xyz;
    a=projectLens(mix(p,q,.25*i));
    b=projectLens(mix(p,q,.25*(i+1.)));
    // Never draw a chord across a panoramic seam or through the camera.
    if(length(a.xy-b.xy)>.5*size.x)return;
  }
  // A long diagonal must not shade its entire screen-aligned bounding box.
  vec2 delta=b.xy-a.xy;
  vec2 along=dot(delta,delta)>1.e-8?normalize(delta):vec2(1.,0.);
  vec2 across=vec2(-along.y,along.x);
  int corner=gl_VertexID%6;
  bool right=corner==1||corner==4||corner==5;
  bool top=corner==2||corner==3||corner==5;
  vec2 xy=(right?b.xy:a.xy)+(halfWidth+.5)*((right?along:-along)+(top?across:-across));
  gl_Position=vec4(2.*xy/size-1.,0.,1.);
}
