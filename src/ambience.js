// Atmosphere at street level: synthesised street sound and falling rain.
// Every sound is generated in the browser (filtered noise, oscillators and a
// small generative tune), so nothing is downloaded and nothing is recorded.
import * as T from 'three'
const {min,max,random,floor}=Math

// Street sound. Call start() from a click or key press (browsers only allow
// audio after a user gesture), then update() every frame with levels 0–1.
export function streetSound(){
  let ctx=null,master,beds={},engine,music,nextNote=0,note=0,nextBabble=0,muted=false
  function noise(){
    const src=ctx.createBufferSource()
    src.buffer=buffer;src.loop=true;src.start(0,random()*2)
    return src
  }
  let buffer
  // Connect nodes in order.
  function chain(...nodes){for(let i=1;i<nodes.length;i++)nodes[i-1].connect(nodes[i])}
  function filter(type,frequency,Q=.7){const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=Q;return f}
  function gain(v=0){const g=ctx.createGain();g.gain.value=v;return g}
  function setup(){
    ctx=new (window.AudioContext||window.webkitAudioContext)()
    buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    // Pinkish noise: white noise through a simple running filter.
    const data=buffer.getChannelData(0);let b=0
    for(let i=0;i<data.length;i++){b=.97*b+.03*(random()*2-1);data[i]=b*3.2+(random()*2-1)*.18}
    master=gain(muted?0:.9);master.connect(ctx.destination)
    const bus=master
    // Traffic: a low rumble that rises with the cars nearby.
    beds.traffic=gain();chain(noise(),filter('lowpass',420,.4),beds.traffic,bus)
    // Voices: noise through three formant bands whose levels flicker at
    // syllable rate, which reads as distant chatter without words.
    beds.crowd=gain();beds.crowd.connect(bus)
    beds.formants=[[480,3],[1150,4],[2500,5]].map(([f,q])=>{
      const g=gain();chain(noise(),filter('bandpass',f,q),g,beds.crowd);return g
    })
    // Rain: hiss and a softer low patter.
    beds.rain=gain();beds.rain.connect(bus)
    chain(noise(),filter('highpass',1400,.5),gain(.7),beds.rain)
    chain(noise(),filter('bandpass',380,.8),gain(.5),beds.rain)
    // Engine: two detuned oscillators through a low-pass filter.
    engine={a:ctx.createOscillator(),b:ctx.createOscillator(),f:filter('lowpass',600,1.2),g:gain()}
    engine.a.type='sawtooth';engine.b.type='square'
    engine.a.connect(engine.f);engine.b.connect(engine.f);chain(engine.f,engine.g,bus)
    engine.a.start();engine.b.start()
    // Music from the lighting showrooms: a slow pentatonic tune with echo.
    music=gain();const echo=ctx.createDelay(1),back=gain(.32),wet=gain(.4)
    music.connect(bus);music.connect(echo);chain(echo,back,echo);chain(echo,wet,bus)
    echo.delayTime.value=.42
  }
  const scale=[0,2,4,7,9,12,14,16]
  function tone(time,freq,length,level,type='triangle'){
    const o=ctx.createOscillator(),g=gain()
    o.type=type;o.frequency.value=freq
    g.gain.setValueAtTime(0,time);g.gain.linearRampToValueAtTime(level,time+.02)
    g.gain.exponentialRampToValueAtTime(.0005,time+length)
    chain(o,g,music);o.start(time);o.stop(time+length+.05)
  }
  function compose(){
    // Schedule a little ahead: a wandering melody over a two-chord pad.
    while(nextNote<ctx.currentTime+.25){
      const beat=note%16
      note+=random()<.85?(random()<.5?1:-1):0
      const step=scale[((note%scale.length)+scale.length)%scale.length]
      if(random()<.78)tone(nextNote,261.63*2**(step/12),.9,.09)
      if(beat%8===0)for(const s of beat?[5,9,12]:[0,4,7])tone(nextNote,130.81*2**(s/12),2.6,.035,'sine')
      note=(note+1)%64;nextNote+=.34
    }
  }
  const set=(param,v,t=.25)=>param.setTargetAtTime(v,ctx.currentTime,t)
  return {
    get on(){return !!ctx&&!muted},
    start(){
      if(!ctx)setup()
      if(ctx.state==='suspended')ctx.resume()
    },
    mute(b){muted=b;if(ctx)set(master.gain,b?0:.9,.1)},
    // levels: {traffic, crowd, music, rain, engine (m/s or null), throttle}
    update(l){
      if(!ctx||ctx.state!=='running')return
      set(beds.traffic.gain,.05+.5*min(1,l.traffic))
      set(beds.rain.gain,.32*l.rain,.8)
      set(beds.crowd.gain,.22*min(1,l.crowd),.6)
      if(ctx.currentTime>nextBabble){
        nextBabble=ctx.currentTime+.09+random()*.12
        for(const g of beds.formants)set(g.gain,random()<.55?random()*.9:.05,.04)
      }
      set(music.gain,.5*l.music,.8)
      if(l.music>.02){if(nextNote<ctx.currentTime)nextNote=ctx.currentTime+.05;compose()}
      if(l.engine===null)set(engine.g.gain,0,.15)
      else{
        // Gear changes every 7 m/s or so drop the pitch back down.
        const v=Math.abs(l.engine),gear=min(4,floor(v/7)),rpm=v-gear*7
        set(engine.a.frequency,38+rpm*9+gear*6,.08);set(engine.b.frequency,(38+rpm*9+gear*6)*.503,.08)
        set(engine.f.frequency,420+rpm*90+l.throttle*500,.1)
        set(engine.g.gain,.06+.05*l.throttle+v*.002,.1)
      }
    },
    // A footstep: a short, soft thud with a little grit.
    foot(run){
      if(!ctx||muted)return
      const t=ctx.currentTime,src=noise(),g=gain()
      chain(src,filter('bandpass',run>.5?260:200,1.4),g,master)
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.32+.2*run,t+.008);g.gain.exponentialRampToValueAtTime(.001,t+.11)
      src.stop(t+.15)
    },
    // A crash: a thump and a rattle, louder for harder hits.
    hit(strength){
      if(!ctx||muted)return
      const t=ctx.currentTime,o=ctx.createOscillator(),g=gain(),n=noise(),h=gain()
      o.frequency.setValueAtTime(90,t);o.frequency.exponentialRampToValueAtTime(35,t+.35)
      chain(o,g,master);chain(n,filter('bandpass',1800,.8),h,master)
      const level=min(1,strength/10)
      g.gain.setValueAtTime(.8*level,t);g.gain.exponentialRampToValueAtTime(.001,t+.4)
      h.gain.setValueAtTime(.4*level,t);h.gain.exponentialRampToValueAtTime(.001,t+.25)
      o.start(t);o.stop(t+.45);n.stop(t+.3)
    }
  }
}

// Rain: streaks in a box that follows the camera. The falling is done in the
// vertex shader, so the CPU only moves the box.
export function rainField(scene,count){
  const size=[46,22,46],pos=new Float32Array(count*6),seed=new Float32Array(count*2)
  for(let i=0;i<count;i++){
    const x=(random()-.5)*size[0],y=random()*size[1],z=(random()-.5)*size[2],s=random()
    pos.set([x,y,z,x,y,z],i*6);seed[i*2]=s;seed[i*2+1]=1
  }
  const end=new Float32Array(count*2)
  for(let i=0;i<count;i++)end[i*2+1]=1
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(pos,3))
  g.setAttribute('tail',new T.BufferAttribute(end,1))
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,fog:false,
    uniforms:{time:{value:0},centre:{value:new T.Vector3()},height:{value:size[1]},colour:{value:new T.Color(0xcfd8e2)},strength:{value:1}},
    vertexShader:`
      attribute float tail;
      uniform float time,height;uniform vec3 centre;
      varying float vFade;
      void main(){
        vec3 p=position;
        float speed=9.5+fract(p.x*13.7+p.z*7.1)*3.;
        p.y=mod(p.y-time*speed,height);
        // Wrap the box round the camera so the rain never runs out.
        vec3 box=vec3(46.,height,46.);
        vec3 w=p+vec3(floor((centre.x-p.x)/box.x+.5)*box.x,centre.y-height*.45,floor((centre.z-p.z)/box.z+.5)*box.z);
        w+=vec3(.08,.55,.03)*tail;
        vFade=1.-smoothstep(10.,23.,length(w.xz-centre.xz));
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
    fragmentShader:`
      uniform vec3 colour;uniform float strength;varying float vFade;
      void main(){gl_FragColor=vec4(colour,.42*vFade*strength);}`
  })
  const lines=new T.LineSegments(g,material)
  lines.frustumCulled=false;lines.visible=false;lines.name='雨';lines.renderOrder=5
  scene.add(lines)
  return {
    update(t,cam,strength){
      lines.visible=strength>0
      if(!strength)return
      material.uniforms.time.value=t*.001%1000
      material.uniforms.centre.value.copy(cam.position)
      material.uniforms.strength.value=strength
    },
    dispose(){scene.remove(lines);g.dispose();material.dispose()}
  }
}
