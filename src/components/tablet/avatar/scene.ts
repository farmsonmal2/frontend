// 3D 장면(조명·카메라·아바타). 테스트 페이지와 태블릿이 같이 씀
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { KpFrame } from '../../../types/contract'
import { createAvatar } from './skeleton'

// el 안에 캔버스를 만듦. WebGL을 못 열면 예외
export function createScene(el: HTMLElement, onTick: (dtSec: number) => KpFrame | null) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  const css = getComputedStyle(el)
  const paper = new THREE.Color(css.getPropertyValue('--paper').trim())
  const color = new THREE.Color(css.getPropertyValue('--avatar').trim())

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  el.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = paper
  // 부드러운 환경광 + 위쪽 주광
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a99a, 2))
  const sun = new THREE.DirectionalLight(0xfff4e8, 1.3)
  sun.position.set(0.35, 1.5, 1.1)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 8
  sun.shadow.normalBias = 0.01
  Object.assign(sun.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.1, far: 5 })
  scene.add(sun)

  // 그림자만 받는 뒤판
  const wallGeo = new THREE.PlaneGeometry(6, 4)
  const wallMat = new THREE.ShadowMaterial({ opacity: 0.18 })
  const wall = new THREE.Mesh(wallGeo, wallMat)
  wall.position.z = -0.35
  wall.receiveShadow = true
  scene.add(wall)

  const avatar = createAvatar(color)
  avatar.group.visible = false
  scene.add(avatar.group)

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20)
  camera.position.set(0, -0.05, 1.45) // 머리부터 허리까지, 손이 가운데쯤
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(0, -0.05, 0)
  controls.enableZoom = false
  controls.enablePan = false
  controls.minAzimuthAngle = -Math.PI / 5
  controls.maxAzimuthAngle = Math.PI / 5
  controls.minPolarAngle = Math.PI * 0.42
  controls.maxPolarAngle = Math.PI * 0.56
  controls.update()

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = el
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(el)
  resize()

  let last: number | null = null
  renderer.setAnimationLoop((now: number) => {
    // 탭을 벗어났다 오면 건너뛰지 않게 0.1초로 제한
    const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.1)
    last = now
    const frame = onTick(dt)
    if (!frame) return
    avatar.update(frame)
    avatar.group.visible = true
    controls.update()
    renderer.render(scene, camera)
  })

  return () => {
    renderer.setAnimationLoop(null)
    observer.disconnect()
    controls.dispose()
    avatar.dispose()
    wallGeo.dispose()
    wallMat.dispose()
    sun.shadow.dispose()
    renderer.dispose()
    renderer.domElement.remove()
  }
}
