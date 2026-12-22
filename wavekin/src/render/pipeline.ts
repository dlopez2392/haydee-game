import * as THREE from 'three';
import { BEND, PATH_U } from './path';
import { LAYER, U } from './ctx';
import { COMMON } from './glsl';

export interface Quality { name: string; ratio: number; ssr: boolean; shadows: boolean; shafts: boolean; bloom: number }
export const QUALITIES: Quality[] = [
  { name: 'low', ratio: 0.9, ssr: false, shadows: false, shafts: false, bloom: 3 },
  { name: 'medium', ratio: 1.15, ssr: false, shadows: true, shafts: true, bloom: 4 },
  { name: 'high', ratio: 1.5, ssr: true, shadows: true, shafts: true, bloom: 5 },
  { name: 'ultra', ratio: 2, ssr: true, shadows: true, shafts: true, bloom: 5 },
];

const VS = 'out vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
const HEAD = 'precision highp float; in vec2 vU; out vec4 o; uniform sampler2D t; uniform vec2 px;';

/**
 * Frame order: shadow map, solids plus everything clear on the far side of the waterline, a copy of
 * that for refraction and reflection, the water, then clear things on the near side, then post.
 */
export class Pipeline {
  readonly gl: THREE.WebGLRenderer;
  quality: Quality = QUALITIES[2]!;
  readonly fx = { boost: 0, wet: 0, under: 0, flash: 0, exposure: 1.15, adapt: 0.6, sat: 1.18, fade: 0, rush: 0, tint: new THREE.Vector3(1, 1, 1), motion: 1 };
  private quad = new THREE.Mesh(new THREE.BufferGeometry());
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.Camera();
  private rt!: THREE.WebGLRenderTarget; private copy!: THREE.WebGLRenderTarget; private shaft!: THREE.WebGLRenderTarget; private soft!: THREE.WebGLRenderTarget; private ldr!: THREE.WebGLRenderTarget;
  private chain: THREE.WebGLRenderTarget[] = [];
  private shadow: THREE.WebGLRenderTarget; private sun = new THREE.OrthographicCamera(-30, 30, 46, -46, 1, 170);
  private depthMat: THREE.ShaderMaterial;
  private mCopy = pass(`${HEAD} void main(){ o=texture(t,vU); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  private mDown = pass(`${HEAD} uniform float cut; vec3 g(vec2 d){ return texture(t,vU+d*px).rgb; }
    void main(){ vec3 c=g(vec2(0.))*4.+g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)); c/=8.; if(cut>0.){ c=min(c,vec3(9.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(cut,cut+1.1,l); } o=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } });
  private mUp = pass(`${HEAD} vec3 g(float x,float y){ return texture(t,vU+vec2(x,y)*px).rgb; }
    void main(){ vec3 c=(g(-2.,0.)+g(2.,0.)+g(0.,2.)+g(0.,-2.)+2.*(g(-1.,1.)+g(1.,1.)+g(1.,-1.)+g(-1.,-1.)))/12.; o=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  /** A 4x4 box in four taps: exactly cancels the ordered dither the shafts are marched with. */
  private mSoft = pass(`${HEAD} void main(){ o=.25*(texture(t,vU+vec2(-.5,-.5)*px)+texture(t,vU+vec2(1.5,-.5)*px)+texture(t,vU+vec2(-.5,1.5)*px)+texture(t,vU+vec2(1.5,1.5)*px)); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  private mShaft: THREE.ShaderMaterial; private mFinal: THREE.ShaderMaterial; private mAA: THREE.ShaderMaterial;
  private inv = new THREE.Matrix4(); private sunUv = new THREE.Vector3();
  size = new THREE.Vector2(1, 1);

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.gl.autoClear = false; this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.toneMapping = THREE.NoToneMapping; this.gl.info.autoReset = false;
    this.quad.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad.frustumCulled = false; this.quadScene.add(this.quad);
    const dt = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
    this.shadow = new THREE.WebGLRenderTarget(1024, 1024, { depthTexture: dt, depthBuffer: true });
    // must exist even when shadows are off: an unset shadow sampler makes every draw that declares it fail
    this.gl.initRenderTarget(this.shadow); this.gl.setRenderTarget(this.shadow); this.gl.clear(); this.gl.setRenderTarget(null);
    U.uShadow.value = dt;
    this.sun.layers.set(LAYER.shadow);
    this.depthMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `${BEND} void main(){ mat4 M=modelMatrix;
      #ifdef USE_INSTANCING
      M=M*instanceMatrix;
      #endif
      vec4 w=M*vec4(position,1.); w.xyz=wend(w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`, uniforms: PATH_U, fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }' });
    this.mShaft = pass(`${COMMON} in vec2 vU; uniform sampler2D t; uniform mat4 inv; uniform vec3 sun; uniform float uRushK;
      void main(){ ivec2 bi=ivec2(gl_FragCoord.xy)&3; int bx=bi.x^bi.y; float dn=(float(((bx&1)<<3)|((bi.y&1)<<2)|((bx&2))|((bi.y&2)>>1))+.5)/16.; vec3 acc=vec3(0.);
        if(uCam.y<0.){ vec4 w=inv*vec4(vU*2.-1.,1.,1.); vec3 r=normalize(w.xyz/w.w-uCam); float D=min(textureLod(t,vU,0.).a,46.); if(r.y>0.) D=min(D,-uCam.y/max(r.y,1e-3)); float st=D/12.;
          for(int i=0;i<12;i++){ float s=(float(i)+dn)*st; vec3 P=uCam+r*s; vec2 q=(P.xz-uSun.xz/max(uSun.y,.25)*P.y)*.050; float c=textureLod(uCaus,q+vec2(uTime*.016,uTime*.010),2.6).r*textureLod(uCaus,q*.61-vec2(uTime*.011,0.)+.4,2.2).r; acc+=pow(c*2.6,2.0)*exp(-uAbsorb*(s*.8-P.y*.35))*st; }
          acc*=uSunCol*mix(uShallow,vec3(1.),.35)*(.010+.062*pow(sat(dot(r,uSun)*.5+.5),4.)); }
        else if(sun.z>0.){ vec2 d=(sun.xy-vU)/14.*.92; vec2 u=vU+d*dn; float k=1.; for(int i=0;i<14;i++){ vec4 s=textureLod(t,u,0.); float in_=step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); acc+=min(s.rgb,vec3(6.))*smoothstep(500.,1500.,s.a)*k*in_; k*=.93; u+=d; }
          float e=length((vU-sun.xy)*vec2(.6,1.)); acc*=.017*sun.z*exp(-e*2.4)*uSunCol*.40; }
        oCol=vec4(acc,1.); }`, { ...U, t: { value: null }, inv: { value: this.inv }, sun: { value: this.sunUv }, uRushK: { value: 0 } });
    this.mFinal = pass(`${COMMON} in vec2 vU; uniform sampler2D t; uniform sampler2D bl; uniform sampler2D sf; uniform vec4 k; uniform vec4 k2; uniform vec3 tint; uniform float asp; uniform float rush;
      // k: boost, wet, under, flash   k2: exposure, saturation, fade, motion
      vec3 drops(vec2 u,float sc,float sp){ vec2 g=vec2(u.x*asp,u.y)*sc; g.y+=uTime*sp*(.4+hash(vec2(floor(g.x),2.))); vec2 id=floor(g),f=fract(g)-.5; float h=hash(id); vec2 c=(vec2(hash(id+3.),hash(id+7.))-.5)*.46; float r=.08+.17*h*h; vec2 q=(f-c)*vec2(1.,.86); float d=length(q); float m=smoothstep(r,r*.55,d)*step(.70,h); return vec3(q/r*m,m); }
      void main(){ vec2 u=vU; vec2 c=u-.5; float m=k2.w; vec2 off=vec2(0.); float dm=0.;
        if(k.y>.01){ vec3 a=drops(u,7.,.55),b=drops(u+.31,13.,.25); float w=smoothstep(0.,.5,k.y); off-=(a.xy*.055+b.xy*.028)*w; dm=(a.z+b.z*.6)*w; float sheet=smoothstep(.55,1.,k.y); off+=sheet*.022*vec2(sin(u.y*17.+uTime*9.),sin(u.x*13.+u.y*9.-uTime*13.)); }
        off+=k.z*.0022*vec2(sin(u.y*21.+uTime*2.1),cos(u.x*17.+uTime*1.7))*m; u+=off;
        float r2=dot(c,c); float ca=(.0012+k.x*.0065*m)*(.3+r2*4.); vec3 col;
        if(k.x>.04&&m>.5){ col=vec3(0.); float wt=0.; for(int i=0;i<6;i++){ float s=float(i)/6.*k.x*.085*smoothstep(.02,.35,r2); vec2 q=u-c*s; float w=1.-float(i)*.10; col+=vec3(texture(t,q-c*ca).r,texture(t,q).g,texture(t,q+c*ca).b)*w; wt+=w; } col/=wt; }
        else col=vec3(texture(t,u-c*ca).r,texture(t,u).g,texture(t,u+c*ca).b);
        col+=texture(sf,u).rgb; vec3 b=texture(bl,u).rgb; col+=b*(.050+dm*.04);
        if(rush>0.){ float a=atan(c.y*1./asp,c.x); float l=texture(uCaus,vec2(a*1.2,length(c)*.10-uTime*.55)).r; col+=(.5+.5*cos(6.283*(a*.32+uTime*.6+vec3(0.,.33,.67))))*pow(l,2.5)*smoothstep(.08,.42,r2)*rush*.75; }
        col+=k.w*vec3(1.,.97,.9); col*=tint*k2.x; float pk=max(col.r,max(col.g,col.b))+1e-4; vec3 hue=col/pk; vec3 x=mix(1.-exp(-col),pow(hue,vec3(1.+.12*pk/(1.+pk)))*(1.-exp(-pk)),.55); x=mix(x,vec3(1.),smoothstep(3.,14.,pk)*.8); x=pow(x,vec3(1./2.2)); x=mix(x,x*x*(3.-2.*x),.30); float L=dot(x,vec3(.3,.59,.11)); float sa=max(x.r,max(x.g,x.b))-min(x.r,min(x.g,x.b)); x=max(mix(vec3(L),x,k2.y+.38*(1.-sa)),0.); x*=1.-smoothstep(.20,.70,r2)*.26; x=mix(x,vec3(.015,.05,.12),k2.z);
        x+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+fract(uTime)*60.,vec2(.06711056,.00583715))))-.5)/160.; oCol=vec4(clamp(x,0.,1.),dot(clamp(x,0.,1.),vec3(.299,.587,.114))); }`,
      { ...U, t: { value: null }, bl: { value: null }, sf: { value: null }, k: { value: new THREE.Vector4() }, k2: { value: new THREE.Vector4() }, tint: { value: this.fx.tint }, asp: { value: 1 }, rush: { value: 0 } });
    this.mAA = pass(`${HEAD} void main(){ vec4 m=texture(t,vU); float a=texture(t,vU+vec2(-1.,-1.)*px).a,b=texture(t,vU+vec2(1.,-1.)*px).a,c=texture(t,vU+vec2(-1.,1.)*px).a,d=texture(t,vU+vec2(1.,1.)*px).a;
      float lo=min(m.a,min(min(a,b),min(c,d))),hi=max(m.a,max(max(a,b),max(c,d))); if(hi-lo<max(.03,hi*.10)){ o=vec4(m.rgb,1.); return; }
      vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03125,.0078125); float q=1./(min(abs(g.x),abs(g.y))+r); g=clamp(g*q,-8.,8.)*px;
      vec4 A=.5*(texture(t,vU+g*(1./3.-.5))+texture(t,vU+g*(2./3.-.5))); vec4 B=A*.5+.25*(texture(t,vU-g*.5)+texture(t,vU+g*.5)); o=vec4((B.a<lo||B.a>hi)?A.rgb:B.rgb,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  }

  resize(w: number, h: number, scale = 1): void {
    const r = Math.min(window.devicePixelRatio || 1, this.quality.ratio) * scale;
    this.gl.setPixelRatio(1); this.gl.setSize(Math.max(2, Math.round(w * r)), Math.max(2, Math.round(h * r)), false);
    const W = this.gl.domElement.width, H = this.gl.domElement.height; this.size.set(W, H);
    for (const x of [this.rt, this.copy, this.shaft, this.soft, this.ldr, ...this.chain]) x?.dispose();
    const mk = (a: number, b: number, type: THREE.TextureDataType = THREE.HalfFloatType, depth = false): THREE.WebGLRenderTarget =>
      new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: depth, generateMipmaps: false });
    this.rt = mk(W, H, THREE.HalfFloatType, true); this.copy = mk(W / 2, H / 2); this.shaft = mk(W / 4, H / 4); this.soft = mk(W / 4, H / 4); this.ldr = mk(W, H, THREE.UnsignedByteType);
    this.chain = Array.from({ length: this.quality.bloom }, (_, i) => mk(W / 2 ** (i + 1), H / 2 ** (i + 1)));
    U.uScene.value = this.copy.texture; U.uRes.value.set(W, H); U.uSSR.value = this.quality.ssr ? 1 : 0; U.uDetail.value = this.quality.shadows ? 1 : 0.4; U.uShadowK.value = this.quality.shadows ? 1 : 0;
  }

  private blit(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, from?: THREE.Texture): void {
    if (from) m.uniforms['t']!.value = from;
    this.quad.material = m; this.gl.setRenderTarget(to); this.gl.render(this.quadScene, this.quadCam);
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, focus: THREE.Vector3): void {
    const gl = this.gl, q = this.quality;
    gl.info.reset();
    cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); U.uProj.value.copy(cam.projectionMatrix); U.uView.value.copy(cam.matrixWorldInverse);
    if (q.shadows) {
      const s = U.uSun.value;
      const cx = Math.round(focus.x * 4) / 4, cz = Math.round((focus.z - 30) * 4) / 4;
      // a very low sun would throw kilometre-long shadows; lift it for the shadow map only
      this.sun.position.set(s.x, Math.max(s.y, 0.42), s.z).normalize().multiplyScalar(85); this.sun.position.x += cx; this.sun.position.z += cz; this.sun.lookAt(cx, 0, cz); this.sun.updateMatrixWorld(); this.sun.updateProjectionMatrix();
      U.uShadowM.value.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse);
      scene.overrideMaterial = this.depthMat; gl.setRenderTarget(this.shadow); gl.clear(); gl.render(scene, this.sun); scene.overrideMaterial = null;
    }
    const above = cam.position.y >= 0;
    U.uSide.value = above ? -1 : 1;
    cam.layers.set(LAYER.opaque); cam.layers.enable(LAYER.clear);
    gl.setRenderTarget(this.rt); gl.clear(); gl.render(scene, cam);
    this.blit(this.mCopy, this.copy, this.rt.texture);
    gl.setRenderTarget(this.rt); cam.layers.set(LAYER.water); gl.render(scene, cam);
    U.uSide.value = above ? 1 : -1; cam.layers.set(LAYER.clear); gl.render(scene, cam);

    if (q.shafts) {
      this.inv.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert();
      const p = this.sunUv.copy(U.uSun.value).multiplyScalar(500).add(cam.position).project(cam); const vis = p.z < 1 ? Math.max(0, 1.6 - Math.max(Math.abs(p.x), Math.abs(p.y))) : 0;
      p.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, Math.min(1, vis)); this.blit(this.mShaft, this.shaft, this.rt.texture);
      this.mSoft.uniforms['px']!.value.set(1 / this.shaft.width, 1 / this.shaft.height); this.blit(this.mSoft, this.soft, this.shaft.texture);
    }
    this.chain.forEach((c, i) => {
      const src = i ? this.chain[i - 1]! : this.rt;
      this.mDown.uniforms['px']!.value.set(1 / src.width, 1 / src.height); this.mDown.uniforms['cut']!.value = i ? 0 : this.fx.under > 0.5 ? 1.0 : 2.0; this.blit(this.mDown, c, src.texture);
    });
    for (let i = this.chain.length - 1; i > 0; i--) { const s = this.chain[i]!; this.mUp.uniforms['px']!.value.set(1 / s.width, 1 / s.height); this.blit(this.mUp, this.chain[i - 1]!, s.texture); }
    const u = this.mFinal.uniforms, f = this.fx;
    u['bl']!.value = this.chain[0]!.texture; u['sf']!.value = q.shafts ? this.soft.texture : this.black(); (u['k']!.value as THREE.Vector4).set(f.boost, f.wet, f.under, f.flash); (u['k2']!.value as THREE.Vector4).set(f.exposure * f.adapt, f.sat, f.fade, f.motion); u['asp']!.value = this.size.x / this.size.y; u['rush']!.value = f.rush * f.motion;
    this.blit(this.mFinal, this.ldr, this.rt.texture);
    this.mAA.uniforms['px']!.value.set(1 / this.size.x, 1 / this.size.y); this.blit(this.mAA, null, this.ldr.texture);
  }
  private blackTex?: THREE.DataTexture;
  private black(): THREE.Texture { if (!this.blackTex) { this.blackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.blackTex.needsUpdate = true; } return this.blackTex; }
}
