import * as THREE from 'three';
import { LAYER, material } from './ctx';
import { SEABED, WAVE } from './glsl';

/** A grid that is dense near the camera and stretches out to the horizon. Rides along with the camera. */
function sheet(nx: number, nz: number, halfX: number, near: number, far: number, bend: number): THREE.BufferGeometry {
  const p = new Float32Array((nx + 1) * (nz + 1) * 3), idx = new Uint32Array(nx * nz * 6);
  for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = (i / nx) * 2 - 1, v = j / nz;
    p[k++] = Math.sign(u) * halfX * (0.12 * Math.abs(u) + 0.88 * Math.abs(u) ** bend);
    p[k++] = 0;
    p[k++] = near - (near + far) * (0.14 * v + 0.86 * v ** bend);
  }
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.set([a, b, c, b, d, c], k); k += 6;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

export class Ocean {
  readonly surface: THREE.Mesh;
  readonly bed: THREE.Mesh;
  readonly sky: THREE.Mesh;

  constructor() {
    this.surface = new THREE.Mesh(sheet(90, 150, 420, 14, 620, 2.6), material({
      side: THREE.DoubleSide,
      vertex: /* glsl */ `out vec3 vP; uniform float uTime; uniform vec3 uCam; uniform vec4 uRing[8]; ${WAVE}
        void main(){ vec3 p=(modelMatrix*vec4(position,1.)).xyz; float d=distance(p.xz,uCam.xz); float h=waveH(p.xz,uTime);
          for(int i=0;i<8;i++){ float a=uTime-uRing[i].z; if(a<3.){ float r=distance(p.xz,uRing[i].xy); float w=(r-a*7.5)*1.1; h+=uRing[i].w*.42*exp(-w*w*.22)*cos(w*1.9)*exp(-a*1.5); } }
          p.y=h*smoothstep(420.,120.,d); vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragment: /* glsl */ `in vec3 vP; uniform sampler2D uScene; uniform sampler2D uWater; uniform vec2 uRes; uniform vec4 uRing[8]; uniform mat4 uProj; uniform mat4 uView; uniform float uSSR; uniform vec3 uFoam; uniform vec3 uHero; uniform float uRush; ${WAVE}
        vec3 ssr(vec3 P,vec3 R,vec3 base,float dist){ float t=1.2+dist*.03; vec4 hit=vec4(0.);
          for(int i=0;i<14;i++){ vec3 q=P+R*t; vec4 c=uProj*(uView*vec4(q,1.)); if(c.w<=0.) break; vec2 u=c.xy/c.w*.5+.5; if(u.x<0.||u.x>1.||u.y>1.||u.y<0.) break;
            vec4 s=textureLod(uScene,u,0.); float dq=distance(q,uCam); if(s.a<dq&&s.a>dist&&dq-s.a<t*.6+2.){ vec2 e=min(u,1.-u); hit=vec4(s.rgb,smoothstep(0.,.06,min(e.x,e.y))); break; } t*=1.36; }
          return mix(base,hit.rgb,hit.a); }
        void main(){
          vec3 V=uCam-vP; float d=length(V); V/=d; vec2 p=laid(vP).xz; vec2 uv=gl_FragCoord.xy/uRes;
          vec2 g=waveG(p,uTime)*smoothstep(420.,60.,d);
          vec4 a=texture(uWater,p*.055+uTime*vec2(.012,.020)), b=texture(uWater,p*.137+uTime*vec2(-.026,.017)), c=texture(uWater,p*.021-uTime*vec2(.004,.009));
          vec2 fine=((a.xy-.5)*.55+(b.xy-.5)*.40*smoothstep(60.,6.,d)+(c.xy-.5)*.55)*mix(.10,1.,exp(-d*.030));
          float ringFoam=0.;
          for(int i=0;i<8;i++){ float ag=uTime-uRing[i].z; if(ag<4.){ vec2 q=p-uRing[i].xy; float r=length(q)+.001; float w=(r-ag*7.5)*1.1; float e=uRing[i].w*exp(-w*w*.20)*exp(-ag*1.3); g+=q/r*sin(w*2.1)*e*.8;
            float disc=smoothstep(ag*3.4+1.1,ag*2.0,r)*exp(-ag*1.15); ringFoam+=uRing[i].w*(disc*.62+exp(-w*w*.5)*exp(-ag*2.)*.8); } }
          // the water parts for the swimmer: whatever the light does, you can always see yourself and your pod
          vec2 sw=vec2(vP.x-uHero.x,max(abs(vP.z-uHero.z-6.)-7.,0.)*.8); float own=1.-smoothstep(1.7,4.6,length(sw)); ringFoam*=1.-.62*own; g*=1.-.35*own;
          vec2 G=g+fine*mix(.62,.34,own); vec3 N=normalize(vec3(-G.x,1.,-G.y)); float h=vP.y;
          float sh=shadow(vP); vec3 col; float lace=mix(a.b,b.b,.45);
          if(uCam.y>h-.02&&gl_FrontFacing){
            vec4 s0=texture(uScene,uv); float thick=s0.a-d; vec2 off=N.xz*vec2(.55,-.55)*sat(thick*.22)/(1.+d*.035)*.22; vec4 s=texture(uScene,uv+off); if(s.a<d) s=s0; else thick=s.a-d;
            float nv=sat(dot(N,V)); float F=.02+.98*pow(1.-nv,5.); F=mix(F,min(F,.62),smoothstep(30.,300.,d)); F*=1.-.72*own;
            vec3 R=reflect(-V,N); R.y=abs(R.y)+.015; R=normalize(R); vec3 rf=skyTex(R,1.5+min(d*.012,2.5)); if(uSSR>.5&&d<150.) rf=ssr(vP,normalize(mix(R,reflect(-V,vec3(0.,1.,0.)),.45)),rf,d);
            col=mix(s.rgb,rf,F);
            float up=sat((h/uSwell+.45)*1.1); vec3 L=uSunCol; col+=uShallow*L*(.030+.20*up*up*pow(sat(dot(-V,uSun)*.55+.45),3.))*mix(.4,1.,sh)*(1.-F)*(1.-.6*own);
            float tight=mix(520.,120.,sat(d/160.)); float sp=pow(sat(dot(R,uSun)),tight); col+=L*sp*(5.5*sh)*(1.-.7*own);
            float gl=pow(sat(dot(normalize(vec3(R.x*.85,R.y*.55,R.z)),normalize(vec3(uSun.x*.85,uSun.y*.55,uSun.z)))),46.); col+=L*gl*.30*sh*smoothstep(.42,.75,a.r*.5+b.g*.5+.12);
            float shore=smoothstep(1.5,.0,thick)*step(s0.a,900.); shore=max(shore,.55*smoothstep(3.2,.6,thick)*(.5+.5*sin(thick*4.-uTime*3.)));
            // rocks get a foam line; swimmers just under the surface must stay in full colour (the hero, and the trail of pod behind)
            shore*=mix(.05,1.,smoothstep(3.6,6.5,length(sw)));
            float crest=smoothstep(.27*uSwell,.55*uSwell,h+(c.b-.4)*.22)*.55; float fo=sat((shore*1.5+crest+ringFoam)*(.25+lace*1.15)-.10);
            col=mix(col,uFoam*(L*.42*mix(.45,1.,sh)+uAmbT*.75),fo*smoothstep(190.,40.,d));
            col=airFog(col,-V,d);
          } else {
            vec3 n=-N; vec3 I=-V; float ci=-dot(n,I); vec3 T=refract(I,n,1.33); vec3 tir=inscatter(vec3(I.x,-I.y,I.z),1.5)*(1.02+.5*caustic(vec3(p.x,-.2,p.y)));
            if(dot(T,T)>.01){ vec3 w=skyTex(normalize(vec3(T.x,max(T.y,.02),T.z)),1.2); w+=uSunCol*pow(sat(dot(T,uSun)),220.)*9.+uSunCol*pow(sat(dot(T,uSun)),14.)*.35;
              vec4 s=texture(uScene,uv+N.xz*.10); if(s.a>d&&s.a<800.) w=mix(w,s.rgb,.8);
              float F=.03+.97*pow(1.-sat(dot(T,N)),4.); col=mix(w*vec3(.88,1.,1.),tir,F); } else col=tir;
            col+=uSunCol*uShallow*sat(ringFoam)*lace*.8; float sh2=smoothstep(.55,.95,lace)*.10; col+=sh2*uShallow*uSunCol;
            col=waterFog(col,-V,d,max(-uCam.y,0.)*.5);
          }
          oCol=vec4(col,d); }`,
    }));
    this.surface.layers.set(LAYER.water);

    this.bed = new THREE.Mesh(sheet(64, 100, 130, 16, 230, 1.9), material({
      vertex: /* glsl */ `out vec3 vP; ${SEABED}
        void main(){ vec3 p=(modelMatrix*vec4(position,1.)).xyz; p.y=seabed(p.xz); vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      uniforms: { uSand: { value: new THREE.Vector3(1, 0.85, 0.6) }, uSand2: { value: new THREE.Vector3(0.5, 0.4, 0.4) } },
      fragment: /* glsl */ `in vec3 vP; uniform vec3 uSand; uniform vec3 uSand2; uniform sampler2D uWater; uniform float uMagma; ${SEABED}
        void main(){ vec2 p=laid(vP).xz; float e=.35; float h=vP.y; vec2 g=vec2(seabed(p+vec2(e,0.))-h,seabed(p+vec2(0.,e))-h)/e;
          vec4 a=texture(uWater,p*.021), b=texture(uWater,p*.09), c=texture(uWater,p*.31);
          float rip=sin(p.y*2.6+a.r*9.+sin(p.x*.5)*1.2+p.x*.4); float dst=distance(vP,uCam); float fr=exp(-dst*.035);
          vec3 N=normalize(vec3(-g.x-(b.r-.5)*.5,1.,-g.y-(b.g-.5)*.5-cos(p.y*2.6+a.r*9.+sin(p.x*.5)*1.2+p.x*.4)*.26*fr));
          float patchy=smoothstep(.50,.68,a.g*.6+b.r*.4); vec3 alb=mix(uSand,uSand2,patchy*.8); alb*=.84+.16*rip*fr+.20*(c.b-.3)*fr; alb=mix(alb,uSand2*.7,smoothstep(-11.5,-8.,h)*.6);
          Surf s; s.alb=alb; s.N=N; s.ao=1.-.35*patchy; s.gloss=12.; s.spec=.04; s.thin=0.; s.metal=0.; s.glow=vec3(0.);
          if(uMagma>.001){ vec2 w=p+(b.xy-.5)*1.7+(c.xy-.5)*.45; vec4 k=textureLod(uWater,w*.010+.21,3.2), m=textureLod(uWater,w*.021+.57,2.6); float r=min(abs(k.r-.5)*1.1,abs(m.g-.5)*1.5+.012); // the seabed split along lines of fire
            float wide=.018+.030*smoothstep(.35,.7,a.b); float core=smoothstep(wide,wide*.25,r), halo=exp(-r*17.); float beat=.75+.25*sin(uTime*1.6+a.g*14.); s.alb*=mix(1.,.35,sat(halo*1.3)*uMagma);
            s.glow=(vec3(3.6,.95,.10)*core+vec3(2.2,1.7,.5)*core*core*smoothstep(.45,.65,c.b)+vec3(.95,.16,.02)*halo*.75)*beat*uMagma*1.35; }
          put(shade(s,vP),vP); }`,
    }));

    const dome = new THREE.BufferGeometry();
    dome.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
    this.sky = new THREE.Mesh(dome, material({
      uniforms: { uInv: { value: new THREE.Matrix4() } },
      vertex: /* glsl */ `uniform mat4 uInv; out vec3 vD; void main(){ vec4 p=uInv*vec4(position.xy,1.,1.); vD=p.xyz/p.w; gl_Position=vec4(position.xy,.99999,1.); }`,
      fragment: /* glsl */ `in vec3 vD; void main(){ vec3 d=normalize(vD-uCam); vec3 c;
          if(uCam.y<0.){ c=inscatter(d,max(-uCam.y,0.)*.5+max(-d.y,0.)*5.); }
          else if(d.y<0.){ vec3 h=haze(d); vec3 w=inscatter(d,6.); float t=min(uCam.y/max(-d.y,1e-4),4000.); c=mix(w,h,1.-exp(-pow(t*uHazeD,1.5))); }
          else { c=skyTex(d,0.); float m=dot(d,uSun); c+=uSunCol*uDisc*(smoothstep(.99925,.99965,m)*14.+pow(sat(m),900.)*1.6+pow(sat(m),60.)*.22); c=mix(haze(d),c,smoothstep(0.,.035,d.y)); }
          oCol=vec4(c,2000.); }`,
    }));
    this.sky.frustumCulled = this.surface.frustumCulled = this.bed.frustumCulled = false;
    this.sky.renderOrder = 10; // after solids, so hidden sky is never shaded
    (this.sky.material as THREE.ShaderMaterial).depthWrite = false;
    (this.sky.material as THREE.ShaderMaterial).depthFunc = THREE.LessEqualDepth;
  }

  follow(cam: THREE.PerspectiveCamera): void {
    const x = Math.round(cam.position.x / 2) * 2, z = Math.round(cam.position.z / 2) * 2;
    this.surface.position.set(x, 0, z);
    this.bed.position.set(x, 0, z);
    const m = (this.sky.material as THREE.ShaderMaterial).uniforms['uInv']!.value as THREE.Matrix4;
    m.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert();
  }
}
