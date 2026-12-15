// Sky dome and the sprite used for street-light pools.
import * as T from 'three'

// A gradient sky with soft procedural clouds. `zenith` is shared with the
// scene background so that day and night switch both together.
export function skyDome(zenith){
  const dome=new T.Mesh(new T.SphereGeometry(9000,24,12),new T.ShaderMaterial({
    uniforms:{zenith:{value:zenith},horizon:{value:new T.Color()}},side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`,
    fragmentShader:`varying vec3 dir;uniform vec3 horizon,zenith;
      float noiseSky(vec2 p){
        vec2 grid=floor(p),s=fract(p);
        s=s*s*(3.-2.*s);
        float n=dot(grid,vec2(1.,113.));
        vec4 values=fract(sin(n+vec4(0.,1.,113.,114.))*7344.67);
        return mix(mix(values.x,values.y,s.x),mix(values.z,values.w,s.x),s.y);
      }
      void main(){
        vec3 ray=normalize(dir);
        float altitude=ray.y;
        vec3 tint=mix(horizon,zenith,smoothstep(-.07,.62,altitude));
        if(altitude>.0){
          vec2 p=ray.xz*vec2(1.8,2.5)/(altitude+.09);
          float field=.52*noiseSky(p)+.26*noiseSky(p*2.35)
                      +.14*noiseSky(p*5.2)+.08*noiseSky(p*11.);
          float haze=smoothstep(.39,.77,field)*smoothstep(.035,.28,altitude);
          tint=mix(tint,horizon,haze*.56);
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
