// .kp.json 목록을 3D 아바타로 이어 재생
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { duration, sample, type KpRecording } from './kp'
import { createAvatar } from './skeleton'
import styles from './AvatarView.module.css'

export default function AvatarView({
  recordings,
  loop,
  run,
  speed,
  onIndex,
}: {
  recordings: KpRecording[]
  loop: boolean
  run: number // 바뀌면 처음부터
  speed: number // 재생 배율. 보간은 시간 기준이라 느려도 부드러움
  onIndex?: (i: number) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  // 재생 값은 ref로 넘겨 3D 장면을 다시 만들지 않음
  const play = useRef({ loop, run, speed, onIndex })
  useEffect(() => {
    play.current = { loop, run, speed, onIndex }
  })

  useEffect(() => {
    const el = host.current
    if (!el || recordings.length === 0) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true })
    } catch {
      setFailed(true)
      return
    }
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

    let time = 0
    let last: number | null = null
    let run = play.current.run
    let index = -1
    renderer.setAnimationLoop((now: number) => {
      const state = play.current
      if (state.run !== run) {
        run = state.run
        time = 0
      } else if (last !== null) {
        time += Math.min((now - last) / 1000, 0.1) * state.speed // 탭을 벗어났다 오면 건너뛰지 않게
      }
      last = now
      const total = duration(recordings, state.loop)
      time = state.loop ? time % total : Math.min(time, total)
      const current = sample(recordings, time)
      avatar.update(current.frame)
      if (current.index !== index) {
        index = current.index
        state.onIndex?.(index)
      }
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
  }, [recordings])

  return (
    <div ref={host} className={styles.host} role="img" aria-label="3D 수어 아바타">
      {failed && <p className={styles.failed}>이 기기에서는 3D 화면을 열 수 없어요.</p>}
    </div>
  )
}
