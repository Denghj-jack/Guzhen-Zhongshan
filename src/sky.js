// Sky dome and the sprite used for street-light pools.
import * as T from 'three'

// A gradient sky with procedural clouds, lit from the side of the sun.
// `zenith` is shared with the scene background so that day and night switch
// both together. The viewer sets the other uniforms with the light: `cover`
// is the share of cloud, `stars` their brightness.
export function skyDome(zenith){
  const dome=new T.Mesh(new T.SphereGeometry(9000,24,12),new T.ShaderMaterial({
    uniforms:{zenith:{value:zenith},horizon:{value:new T.Color()},sunColour:{value:new T.Color()},sunDirection:{value:new T.Vector3(-.6,.7,.4)},
      cover:{value:.5},stars:{value:0},drift:{value:0}},side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`,
    fragmentShader:`varying vec3 dir;uniform vec3 horizon,zenith,sunColour,sunDirection;uniform float cover,stars,drift;
      float dice(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float noiseSky(vec2 p){
        vec2 grid=floor(p),s=fract(p);
        s=s*s*(3.-2.*s);
        return mix(mix(dice(grid),dice(grid+vec2(1.,0.)),s.x),mix(dice(grid+vec2(0.,1.)),dice(grid+vec2(1.,1.)),s.x),s.y);
      }
      const mat2 turn=mat2(1.62,1.18,-1.18,1.62);
      float billow(vec2 p){
        float f=.50*noiseSky(p);p=turn*p;f+=.25*noiseSky(p);p=turn*p;
        f+=.125*noiseSky(p);p=turn*p;f+=.0625*noiseSky(p);p=turn*p;return f+.04*noiseSky(p);
      }
      void main(){
        vec3 ray=normalize(dir);
        float altitude=ray.y,sun=max(0.,dot(ray,sunDirection));
        vec3 tint=mix(horizon,zenith,smoothstep(-.07,.62,altitude));
        tint+=sunColour*(.07*pow(sun,6.)+.16*pow(sun,60.)+9.*smoothstep(.99965,.9999,sun));
        if(stars>.01&&altitude>.05){
          vec2 p=ray.xz/(altitude+.4)*160.,cell=floor(p);float r=dice(cell);
          tint+=stars*step(.991,r)*exp(-dot(fract(p)-.5,fract(p)-.5)*60.)*(r-.985)*66.*vec3(.8,.9,1.);
        }
        if(altitude>.0){
          vec2 p=ray.xz/(altitude+.11)*1.15+vec2(drift,drift*.4);
          p+=.35*vec2(noiseSky(p*.8),noiseSky(p*.8+9.));
          float field=billow(p),edge=mix(.70,.30,cover);
          float body=smoothstep(edge,edge+.20,field)*smoothstep(.015,.16,altitude);
          // Thick towards the light means shade on this side.
          float thick=billow(p+sunDirection.xz*.16);
          float lit=clamp(.62+(field-thick)*3.4,0.,1.);
          vec3 bright=horizon*.62+sunColour*(.34+.5*pow(sun,8.)),dark=mix(zenith,horizon,.55)*.70+sunColour*.03;
          vec3 cloud=mix(dark,bright,lit*(1.-.45*smoothstep(edge+.12,edge+.42,field)));
          tint=mix(tint,cloud,body*mix(.55,.92,smoothstep(.03,.3,altitude)));
          // High thin veils.
          float veil=smoothstep(.45,.85,noiseSky(p*vec2(.5,2.6)+20.)*.6+noiseSky(p*vec2(1.3,7.)+40.)*.4);
          tint=mix(tint,bright,veil*.22*smoothstep(.08,.4,altitude));
        }
        gl_FragColor=vec4(tint,1.);
        #include <colorspace_fragment>
      }`
  }))
  dome.frustumCulled=false;dome.renderOrder=50
  return dome
}

// Low-intensity pools along mapped primary roads, omitted from the static mesh.
export function lightPoolCanvas(){
  const lightCanvas=document.createElement('canvas')
  lightCanvas.width=lightCanvas.height=64
  const lightCtx=lightCanvas.getContext('2d'),grad=lightCtx.createRadialGradient(32,32,0,32,32,32)
  for(const [stop,color] of [[0,'#ffffee'],[.13,'#ffe5ad'],[.38,'#ffb55688'],[.68,'#ff9d4522'],[1,'#ff923100']])grad.addColorStop(stop,color)
  lightCtx.fillStyle=grad;lightCtx.fillRect(0,0,64,64)
  return lightCanvas
}
