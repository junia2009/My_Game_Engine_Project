import * as T from 'three'
import { Water } from 'three/addons/objects/Water.js'
import { seaLevel } from './island'

export function skyAndSea(scene: T.Scene) {
  const sun = new T.Vector3()
  const top = new T.Color(),
    horizon = new T.Color(),
    white = new T.Color(0xffffff)
  const sky = new T.Mesh(
    new T.SphereGeometry(450, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        sun: { value: sun },
        drift: { value: 0 },
        topColor: { value: top },
        horizon: { value: horizon },
      },
      vertexShader: `varying vec3 ray;
      void main(){ ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }`,
      fragmentShader: `varying vec3 ray; uniform vec3 sun,topColor,horizon;
    uniform float drift;
    float hash(vec2 p){return fract(sin(dot(p,vec2(37.12,81.8)))*18323.29);}
    float noise2(vec2 p){
      vec2 i=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec3 d=normalize(ray);float t=dot(d,sun);
      vec3 c=mix(horizon,topColor,pow(clamp(d.y,0.,1.),.52));
      float stars=fract(sin(dot(floor(d*370.),vec3(12.9898,78.233,37.719)))*43758.545);
      c+=vec3(.68,.81,1.)*(smoothstep(.997,1.,stars)*smoothstep(.02,.32,d.y)*smoothstep(.02,.27,-sun.y)+smoothstep(.99965,.99973,-t));
      c+=vec3(1.,.72,.34)*(pow(max(t,0.),16.)*.26+pow(max(t,0.),256.)*.87+smoothstep(.99925,.9994,t)*3.);
      if(d.y>.015){
        vec2 q=d.xz/(d.y+.09)*2.+vec2(drift*.024,0.);
        float field=.58*noise2(q)+.29*noise2(q*2.75)+.13*noise2(q*7.);
        float opacity=smoothstep(.47,.75,field)*smoothstep(.015,.19,d.y);
        c=mix(c,mix(horizon,vec3(1.),.32*smoothstep(-.1,.3,sun.y)),opacity*.75);
      }
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  )
  sky.frustumCulled = false
  const light = new T.DirectionalLight(0xffffff, 2)
  light.castShadow = true
  Object.assign(light.shadow.camera, {
    left: -40,
    right: 40,
    top: 40,
    bottom: -40,
    far: 155,
  })
  light.shadow.mapSize.set(1024, 1024)
  light.shadow.normalBias = 0.07
  const fill = new T.HemisphereLight(0xd9f4ff, 0x9b917c)
  const data = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < 128 * 128; i++) {
    const a = ((i % 128) * Math.PI) / 64,
      b = ((i >> 7) * Math.PI) / 64
    data.set(
      [
        128 +
          27 * Math.sin(a * 3 + b * 7 + 2 * Math.sin(3 * a + 2 * b)) +
          17 * Math.cos(a * 11 - b * 5 + 3 * Math.sin(2 * b - a)),
        128 +
          30 * Math.cos(b * 10 - a * 2 + 2 * Math.cos(3 * b - a)) +
          20 * Math.sin(b * 17 + a * 5 + 2 * Math.cos(4 * a + 5 * b)),
        247,
        255,
      ],
      4 * i,
    )
  }
  const normal = new T.DataTexture(data, 128, 128)
  normal.wrapS = normal.wrapT = T.RepeatWrapping
  normal.magFilter = normal.minFilter = T.LinearFilter
  normal.needsUpdate = true
  // Dense near the shoreline, with wide cells at the horizon.
  const plane = new T.PlaneGeometry(650, 650, 112, 112)
  const positions = plane.getAttribute('position')
  const spread = (v: number) => v * 0.22 + (v ** 3 * 0.78) / 325 ** 2
  for (let i = 0; i < positions.count; i++)
    positions.setXY(i, spread(positions.getX(i)), spread(positions.getY(i)))
  const water = new Water(plane, {
    textureWidth: 384,
    textureHeight: 384,
    waterNormals: normal,
    waterColor: 0x007f89,
    sunDirection: sun,
    distortionScale: 1.4,
    fog: true,
  })
  water.material.vertexShader = water.material.vertexShader
    .replaceAll('vec4( position, 1.0 )', 'vec4( swell, 1.0 )')
    .replace(
      'void main() {',
      `void main() {
      vec3 swell=position;
      swell.z=.064*sin(.74*swell.x+.33*swell.y+1.3*time)+.036*sin(.95*swell.y-.56*swell.x-1.8*time);
    `,
    )
  water.rotation.x = -Math.PI / 2
  water.position.y = seaLevel
  const u = water.material.uniforms
  u.size.value = 3.8
  scene.fog = new T.FogExp2(horizon, 0.0045)
  const simple = new T.Mesh(
    new T.PlaneGeometry(650, 650),
    new T.MeshBasicMaterial(),
  )
  simple.rotation.copy(water.rotation)
  simple.position.copy(water.position)
  scene.add(sky, light, fill, water, simple)
  const dusk = new T.Color('#ff915e'),
    night = new T.Color('#101833'),
    ocean = new T.Color('#138791')
  const blue = new T.Color('#2188d4'),
    fade = new T.Color('#c8f1ff'),
    moon = new T.Color('#aacfff')
  return (hour: number, seconds: number, lite: boolean) => {
    sky.material.uniforms.drift.value = seconds
    simple.visible = lite
    water.visible = !lite
    light.castShadow = !lite
    const a = ((hour - 6) * Math.PI) / 12
    sun.set(Math.cos(a), Math.sin(a), -0.42).normalize()
    const day = T.MathUtils.smoothstep(sun.y, -0.17, 0.25)
    const glow = 1 - T.MathUtils.smoothstep(Math.abs(sun.y), 0, 0.36)
    top.set('#04091b').lerp(blue, day)
    horizon
      .copy(night)
      .lerp(fade, day)
      .lerp(dusk, glow * 0.94)
    scene.fog!.color.copy(horizon)
    light.position.copy(sun).multiplyScalar(sun.y < 0 ? -74 : 74)
    light.color.copy(sun.y < 0 ? moon : white).lerp(dusk, glow)
    light.intensity = 0.22 + day * 2.25
    fill.intensity = 0.24 + day * 1.45
    u.sunColor.value.copy(light.color).multiplyScalar(0.1 + day)
    u.waterColor.value.copy(ocean).multiplyScalar(0.08 + day * 0.92)
    simple.material.color.copy(u.waterColor.value).lerp(horizon, 0.15)
    u.time.value = seconds
  }
}
