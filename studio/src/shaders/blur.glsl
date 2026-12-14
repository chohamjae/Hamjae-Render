uniform vec2 axis;
uniform float gain;
void main(){
  vec3 c=texture(blurTex,uv).rgb*.227027;
  c+=(texture(blurTex,uv+axis*1.384615).rgb+texture(blurTex,uv-axis*1.384615).rgb)*.316216;
  c+=(texture(blurTex,uv+axis*3.230769).rgb+texture(blurTex,uv-axis*3.230769).rgb)*.070270;
  result=vec4(c*gain,1.);
}
