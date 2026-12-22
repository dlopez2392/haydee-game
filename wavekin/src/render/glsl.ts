/** GLSL shared by every material: waves, sky, water medium, caustics, shadows and lighting. */

/** Direction x, direction z, wave number, amplitude, speed. Used by the shader and by waveHeight(). */
const WAVES = [
  [0.25, 0.97, 0.21, 0.27, 1.25], [-0.62, 0.78, 0.37, 0.15, 1.75],
  [0.83, 0.56, 0.71, 0.075, 2.4], [-0.2, 0.98, 1.27, 0.035, 3.3],
] as const;
export function waveHeight(x: number, z: number, t: number): number {
  let h = 0;
  for (const [dx, dz, k, a, w] of WAVES) h += a * Math.sin((dx * x + dz * z) * k + t * w);
  return h;
}
const f = (n: number): string => (Number.isInteger(n) ? `${n}.0` : `${n}`);

/** The seabed, shared by the terrain shader and by whatever stands on it. */
export function seabed(x: number, z: number): number {
  const side = Math.min(1, Math.max(0, (Math.abs(x) - 11) / 30));
  return -13.4 + Math.sin(x * 0.17 + z * 0.05) * 0.8 + Math.sin(z * 0.11 - x * 0.07) * 0.9 + Math.sin(x * 0.41 + z * 0.33) * 0.25
    + side * side * (3 - 2 * side) * (5.2 + 2.2 * Math.sin(z * 0.043 + (x > 0 ? 2 : 0)));
}
export const SEABED = /* glsl */ `
float seabed(vec2 p){ float s=clamp((abs(p.x)-11.)/30.,0.,1.);
  return -13.4+sin(p.x*.17+p.y*.05)*.8+sin(p.y*.11-p.x*.07)*.9+sin(p.x*.41+p.y*.33)*.25+s*s*(3.-2.*s)*(5.2+2.2*sin(p.y*.043+(p.x>0.?2.:0.))); }`;

export const WAVE = /* glsl */ `
float waveH(vec2 p,float t){ float h=0.;${WAVES.map(([x, z, k, a, w]) => `h+=${f(a)}*sin(dot(vec2(${f(x)},${f(z)}),p)*${f(k)}+t*${f(w)});`).join('')} return h; }
vec2 waveG(vec2 p,float t){ vec2 g=vec2(0.);${WAVES.map(([x, z, k, a, w]) => `g+=vec2(${f(x)},${f(z)})*${f(a * k)}*cos(dot(vec2(${f(x)},${f(z)}),p)*${f(k)}+t*${f(w)});`).join('')} return g; }`;

export const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
#define PI 3.14159265
uniform float uTime; uniform vec3 uCam; uniform vec3 uSun; uniform vec3 uSunCol;
uniform sampler2D uSkyA; uniform sampler2D uSkyB; uniform float uSkyMix; uniform float uDisc;
uniform vec3 uAmbT; uniform vec3 uAmbB; uniform float uHazeD;
uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uAbsorb;
uniform sampler2D uCaus; uniform float uCausK;
uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform float uShadowK;
float sat(float x){ return clamp(x,0.,1.); }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// ---- sky: panoramas store the front hemisphere with extra pixels straight ahead (see tools/skies.cpp)
vec2 skyUv(vec3 d){ float a=atan(d.x,-d.z); a=a>PI*.5?PI-a:(a<-PI*.5?-PI-a:a);
  float r=a/(PI*.5)/.65*.5, s=sqrt(r*r+.0057843); float q=sign(r+s)*pow(abs(r+s),1./3.)+sign(r-s)*pow(abs(r-s),1./3.);
  return vec2(q*.5+.5, sqrt(asin(clamp(d.y,0.,1.))/(PI*.5))); }
vec3 skyDec(vec3 c){ return pow(c,vec3(2.2))*2.5; }
vec3 skyTex(vec3 d,float lod){ vec2 u=skyUv(d); vec3 a=textureLod(uSkyA,u,lod).rgb; if(uSkyMix>.001) a=mix(a,textureLod(uSkyB,u,lod).rgb,uSkyMix); return skyDec(a); }
vec3 haze(vec3 r){ return skyTex(normalize(vec3(r.x,.045,r.z)),4.5); }
// ---- the water medium, solved analytically along the view ray against a flat waterline
float underFrac(vec3 P){ float c=uCam.y,p=P.y; if(c<0.&&p<0.) return 1.; if(c>=0.&&p>=0.) return 0.; return c<0.? c/(c-p) : p/(p-c); }
vec3 inscatter(vec3 r,float dep){ vec3 s=mix(uShallow,uDeep,1.-exp(-dep*.115)); s*=1.+.85*pow(max(dot(r,uSun),0.),3.)*exp(-dep*.06); return s*(1.+.35*r.y); }
vec3 waterFog(vec3 c,vec3 r,float d,float dep){ d=d*d/(d+11.); vec3 T=exp(-uAbsorb*d*1.12); return c*T+inscatter(r,dep)*(1.-T); }
vec3 airFog(vec3 c,vec3 r,float d){ float k=1.-exp(-pow(d*uHazeD,1.5)); return mix(c,haze(r),k); }
vec3 medium(vec3 c,vec3 P){ vec3 V=P-uCam; float d=length(V); vec3 r=V/d; float u=underFrac(P),du=d*u,da=d-du; float dep=clamp(-(min(uCam.y,0.)+min(P.y,0.))*.5,0.,14.);
  if(uCam.y<0.) return waterFog(da>0.?airFog(c,r,da):c,r,du,dep);
  c=du>0.?waterFog(c,r,du,dep):c; return da>0.?airFog(c,r,da):c; }
// ---- light
float caustic(vec3 P){ vec2 q=(P.xz-uSun.xz/max(uSun.y,.25)*P.y)*.072; float b=clamp(-P.y*.16,0.,1.6);
  float a=textureLod(uCaus,q+vec2(uTime*.021,uTime*.013),b).r, c=textureLod(uCaus,q*1.31+vec2(-uTime*.017,uTime*.019)+.37,b).r; return min(a,c)*1.9+a*c*1.6; }
float shadow(vec3 P){ if(uShadowK<.01) return 1.; vec4 q=uShadowM*vec4(P,1.); vec3 u=q.xyz*.5+.5; vec2 e=abs(u.xy-.5)*2.; if(max(e.x,e.y)>.98||u.z>1.) return 1.;
  u.z-=.0022; vec2 o=vec2(.6,.6)/1024.; float s=texture(uShadow,u+vec3(o,0.))+texture(uShadow,u+vec3(-o.x,o.y,0.))+texture(uShadow,u+vec3(o.x,-o.y,0.))+texture(uShadow,u-vec3(o,0.));
  return mix(1.,s*.25,uShadowK*smoothstep(.98,.80,max(e.x,e.y))); }
vec3 sunAt(vec3 P){ return uSunCol*exp(-uAbsorb*max(-P.y,0.)*.30); }
struct Surf{ vec3 alb; vec3 N; float ao; float gloss; float spec; float thin; vec3 glow; };
vec3 shade(Surf s,vec3 P){ vec3 V=normalize(uCam-P); float nl=dot(s.N,uSun),nv=sat(dot(s.N,V)); float sh=shadow(P+s.N*.22); vec3 sun=sunAt(P);
  float dif=sat(nl*.72+.28)*sat(nl*.72+.28)*1.25; float under=smoothstep(.35,-.5,P.y);
  float ca=(P.y<7.)?caustic(P):0.; vec3 L=sun*dif*mix(sh,1.,.12);
  L*=mix(1.,.42+uCausK*ca,under*sat(s.N.y*.7+.55));
  vec3 amb=mix(uAmbB,uAmbT,s.N.y*.5+.5); amb=mix(amb,amb*.35+inscatter(s.N,max(-P.y,0.))*1.25,under)*s.ao;
  amb+=(1.-under)*exp(-max(P.y,0.)*.35)*sat(.55-s.N.y)*uSunCol*uShallow*ca*.55*s.ao; // light thrown up off the water
  vec3 c=s.alb*(L*mix(1.,s.ao,.6)+amb);
  c+=s.alb*sun*s.thin*pow(sat(dot(-V,uSun)*.5+.5),4.)*mix(.35,1.,sh)*.9;                    // light through thin things
  vec3 H=normalize(V+uSun); c+=sun*s.spec*pow(sat(dot(s.N,H)),s.gloss)*(s.gloss*.045+.15)*sh*sat(nl*4.+.4);
  float fr=pow(1.-nv,4.); c+=mix(uAmbT,sun*.55,sat(dot(-V,uSun)*.6+.4))*fr*(.30+s.spec)*s.ao;
  return c+s.glow; }
out vec4 oCol;
void put(vec3 c,vec3 P){ oCol=vec4(medium(c,P),distance(P,uCam)); }
`;
