#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D ids, depth, normals;
uniform mat4 invVP;
uniform vec4 viewport;
uniform bool checkOwner;
uniform float pixelScale;
flat in float ownerId;
in vec3 point;
out vec4 outMask;
void main(){
  ivec2 pixel=ivec2(gl_FragCoord.xy);
  float z=texelFetch(depth,pixel,0).r;
  if(z>=1.)discard;
  if(!checkOwner){
    if(gl_FragCoord.z-z>.000002)discard;
  }else{
    // Compare the subpixel edge to the tangent plane of the visible surface.
    // A projected field marking need not own the pixel centre on a shallow plane.
    vec2 coord=(gl_FragCoord.xy-viewport.xy)/viewport.zw;
    vec4 v=invVP*vec4(vec3(coord,z)*2.-1.,1.);
    vec3 error=(point-v.xyz/v.w)*(gl_FragCoord.w/pixelScale);
    vec3 n=normalize(texelFetch(normals,pixel,0).xyz*2.-1.);
    vec2 id=round(texelFetch(ids,pixel,0).rg*255.);
    bool same=id.x+id.y*256.==ownerId;
    if(dot(error,error)>81. || abs(dot(error,n))>(same?.32:.125))discard;
  }
  outMask=vec4(1.,0.,0.,0.);
}
