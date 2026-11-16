"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import type { HandLandmarker } from "@mediapipe/tasks-vision"
import * as THREE from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { Brush, CameraOff, ChevronDown, ChevronUp, Expand, Hand, List, LoaderCircle, MoveHorizontal, MousePointer2, RotateCcw, Trash2, ZoomIn, ZoomOut } from "lucide-react"
import { LOWER_PERMANENT_TOOTH_ORDER, UPPER_PERMANENT_TOOTH_ORDER, modelToothNumber } from "@/lib/dental/tooth-numbering"

type Tool = "select" | "mark" | "remove"
type Condition = "Healthy" | "Cavity" | "Plaque" | "Sensitive"
const conditionColors: Record<Condition, number> = { Healthy: 0x34d399, Cavity: 0xfb7185, Plaque: 0xfbbf24, Sensitive: 0x60a5fa }
const chartConditionColors: Record<string, number> = {
  decayed: 0xdc2626, missing: 0x9ca3af, bridge: 0x86efac, reset: 0xfca5a5,
  attrition: 0x9333ea, mobile: 0xb45309, partial: 0xd6b98c, extraction: 0xf59e0b,
  caries: 0x991b1b, filled: 0x1d4ed8, implant: 0x0d9488, abutment: 0x166534,
  abrasion: 0xf87171, abfraction: 0x7f1d1d, impacted: 0x92400e, unerupted: 0xfde68a,
  rct: 0x14b8a6, healthy: 0xe5e7eb,
}
const chartConditionLabels: Record<string, string> = {
  decayed: "Decayed / Urgent", missing: "Missing Tooth", bridge: "Bridge Pontic",
  reset: "Reset Action", attrition: "Attrition", mobile: "Mobile", partial: "Partially Impacted",
  extraction: "For Extraction", caries: "Recurrent Caries", filled: "Filled / Composite",
  implant: "Implant", abutment: "Abutment", abrasion: "Abrasion", abfraction: "Abfraction",
  impacted: "Impacted", unerupted: "Unerupted", rct: "RCT Treated", healthy: "Healthy / Sound",
}
const upperTeeth = UPPER_PERMANENT_TOOTH_ORDER
const lowerTeeth = LOWER_PERMANENT_TOOTH_ORDER
let restoreMediaPipeConsoleFilter: (() => void) | null = null

function installMediaPipeConsoleFilter() {
  if (restoreMediaPipeConsoleFilter) return
  const originalError = console.error
  const filteredError: typeof console.error = (...args) => {
    const isXnnpackInfo = args.some((argument) => typeof argument === "string" && argument.includes("Created TensorFlow Lite XNNPACK delegate for CPU."))
    if (isXnnpackInfo) console.info(...args)
    else originalError.apply(console, args)
  }
  console.error = filteredError
  restoreMediaPipeConsoleFilter = () => {
    if (console.error === filteredError) console.error = originalError
    restoreMediaPipeConsoleFilter = null
  }
}

type JawSeam = { slope: number; intercept: number }

function splitGeometryAtSeam(geometry: THREE.BufferGeometry, seam: JawSeam) {
  const position = geometry.getAttribute("position")
  const index = geometry.index
  if (!position || !index) return null
  const upperPositions: number[] = []
  const lowerPositions: number[] = []
  const upperNormals: number[] = []
  const lowerNormals: number[] = []
  const upperUvs: number[] = []
  const lowerUvs: number[] = []
  const uv = geometry.getAttribute("uv")
  const normal = geometry.getAttribute("normal")
  type Vertex = { position: THREE.Vector3; normal?: THREE.Vector3; uv?: THREE.Vector2 }
  const readVertex = (vertexIndex: number): Vertex => ({
    position: new THREE.Vector3(position.getX(vertexIndex), position.getY(vertexIndex), position.getZ(vertexIndex)),
    ...(normal ? { normal: new THREE.Vector3(normal.getX(vertexIndex), normal.getY(vertexIndex), normal.getZ(vertexIndex)) } : {}),
    ...(uv ? { uv: new THREE.Vector2(uv.getX(vertexIndex), uv.getY(vertexIndex)) } : {}),
  })
  const interpolate = (a: Vertex, b: Vertex) => {
    const distanceA = a.position.y - (seam.intercept + seam.slope * a.position.z)
    const distanceB = b.position.y - (seam.intercept + seam.slope * b.position.z)
    const t = THREE.MathUtils.clamp(distanceA / (distanceA - distanceB), 0, 1)
    return {
      position: a.position.clone().lerp(b.position, t),
      ...(a.normal && b.normal ? { normal: a.normal.clone().lerp(b.normal, t).normalize() } : {}),
      ...(a.uv && b.uv ? { uv: a.uv.clone().lerp(b.uv, t) } : {}),
    }
  }
  const clip = (vertices: Vertex[], keepUpper: boolean) => {
    const result: Vertex[] = []
    for (let i = 0; i < vertices.length; i += 1) {
      const current = vertices[i]
      const next = vertices[(i + 1) % vertices.length]
      const currentDistance = current.position.y - (seam.intercept + seam.slope * current.position.z)
      const nextDistance = next.position.y - (seam.intercept + seam.slope * next.position.z)
      const currentInside = keepUpper ? currentDistance >= 0 : currentDistance <= 0
      const nextInside = keepUpper ? nextDistance >= 0 : nextDistance <= 0
      if (currentInside) result.push(current)
      if (currentInside !== nextInside && Math.abs(next.position.y - current.position.y) > 1e-8) result.push(interpolate(current, next))
    }
    return result
  }
  for (let face = 0; face < index.count; face += 3) {
    const vertexIndices = [index.getX(face), index.getX(face + 1), index.getX(face + 2)]
    // The source asset packs the tongue into the narrow central gum texture
    // island. Keep that surface whole on the lower jaw instead of cutting it
    // across the seam, which creates the detached dark slab.
    const tongueFace = uv !== undefined && vertexIndices.every((vertexIndex) => {
      const wrappedU = uv.getX(vertexIndex) - Math.floor(uv.getX(vertexIndex))
      return wrappedU >= 0.45 && wrappedU <= 0.55 && uv.getY(vertexIndex) >= 0.82
    })
    if (tongueFace) {
      for (const vertexIndex of vertexIndices) {
        lowerPositions.push(position.getX(vertexIndex), position.getY(vertexIndex), position.getZ(vertexIndex))
        if (normal) lowerNormals.push(normal.getX(vertexIndex), normal.getY(vertexIndex), normal.getZ(vertexIndex))
        if (uv) lowerUvs.push(uv.getX(vertexIndex), uv.getY(vertexIndex))
      }
      continue
    }
    const triangle = vertexIndices.map(readVertex)
    for (const [keepUpper, positions, normals, uvs] of [[true, upperPositions, upperNormals, upperUvs], [false, lowerPositions, lowerNormals, lowerUvs]] as const) {
      const polygon = clip(triangle, keepUpper)
      for (let i = 1; i < polygon.length - 1; i += 1) {
        for (const vertex of [polygon[0], polygon[i], polygon[i + 1]]) {
          positions.push(vertex.position.x, vertex.position.y, vertex.position.z)
          if (normal && vertex.normal) normals.push(vertex.normal.x, vertex.normal.y, vertex.normal.z)
          if (uv && vertex.uv) uvs.push(vertex.uv.x, vertex.uv.y)
        }
      }
    }
  }
  if (!upperPositions.length || !lowerPositions.length) return null
  const makePart = (positions: number[], normals: number[], uvs: number[]) => {
    const part = new THREE.BufferGeometry()
    part.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
    if (normal) part.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3))
    else part.computeVertexNormals()
    if (uv) part.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2))
    part.computeBoundingBox()
    part.computeBoundingSphere()
    return part
  }
  return { upper: makePart(upperPositions, upperNormals, upperUvs), lower: makePart(lowerPositions, lowerNormals, lowerUvs) }
}

function findJawSeam(geometry: THREE.BufferGeometry): JawSeam {
  const position = geometry.getAttribute("position")
  const index = geometry.index
  if (!position || !index) {
    geometry.computeBoundingBox()
    const bounds = geometry.boundingBox
    return { slope: 0, intercept: bounds ? (bounds.min.y + bounds.max.y) / 2 : 0 }
  }
  const parent = Array.from({ length: position.count }, (_, vertex) => vertex)
  const find = (vertex: number): number => {
    let root = vertex
    while (parent[root] !== root) root = parent[root]
    while (parent[vertex] !== vertex) {
      const next = parent[vertex]
      parent[vertex] = root
      vertex = next
    }
    return root
  }
  for (let face = 0; face < index.count; face += 3) {
    const a = find(index.getX(face))
    const b = find(index.getX(face + 1))
    const c = find(index.getX(face + 2))
    parent[a] = b
    parent[c] = b
  }
  const components = new Map<number, { y: number; z: number; faces: number }>()
  for (let face = 0; face < index.count; face += 3) {
    const a = index.getX(face)
    const b = index.getX(face + 1)
    const c = index.getX(face + 2)
    const root = find(a)
    const component = components.get(root) ?? { y: 0, z: 0, faces: 0 }
    component.y += (position.getY(a) + position.getY(b) + position.getY(c)) / 3
    component.z += (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3
    component.faces += 1
    components.set(root, component)
  }
  const centers = [...components.values()].map(({ y, z, faces }) => ({ y: y / faces, z: z / faces }))
  if (centers.length < 2) return { slope: 0, intercept: centers[0]?.y ?? 0 }

  // Fit the jaw seam to the gap between the two tooth arches. The arch curves
  // across the model's depth, so a sloped plane keeps posterior teeth intact.
  let bestSlope = 0
  let bestResiduals: number[] = []
  let bestGap = Number.NEGATIVE_INFINITY
  for (let slope = -0.5; slope <= 0.05; slope += 0.005) {
    const residuals = centers.map(({ y, z }) => y - slope * z).sort((a, b) => a - b)
    const middle = Math.floor(residuals.length / 2)
    const gap = residuals.length % 2 === 0
      ? residuals[middle] - residuals[middle - 1]
      : 0
    if (gap > bestGap) {
      bestGap = gap
      bestSlope = slope
      bestResiduals = residuals
    }
  }
  const middle = Math.floor(bestResiduals.length / 2)
  return {
    slope: bestSlope,
    intercept: bestResiduals.length % 2 === 0
      ? (bestResiduals[middle - 1] + bestResiduals[middle]) / 2
      : bestResiduals[middle],
  }
}

type ToothComponent = { geometry: THREE.BufferGeometry; center: THREE.Vector3 }

function splitTeethByConnectedComponent(geometry: THREE.BufferGeometry, seam: JawSeam) {
  const position = geometry.getAttribute("position")
  const index = geometry.index
  if (!position || !index) return { upper: [] as ToothComponent[], lower: [] as ToothComponent[] }
  const parent = Array.from({ length: position.count }, (_, vertex) => vertex)
  const find = (vertex: number): number => {
    let root = vertex
    while (parent[root] !== root) root = parent[root]
    while (parent[vertex] !== vertex) {
      const next = parent[vertex]
      parent[vertex] = root
      vertex = next
    }
    return root
  }
  for (let face = 0; face < index.count; face += 3) {
    const a = find(index.getX(face))
    const b = find(index.getX(face + 1))
    const c = find(index.getX(face + 2))
    parent[a] = b
    parent[c] = b
  }
  const components = new Map<number, { indices: number[]; distance: number; x: number; y: number; z: number; faces: number }>()
  for (let face = 0; face < index.count; face += 3) {
    const a = index.getX(face)
    const b = index.getX(face + 1)
    const c = index.getX(face + 2)
    const root = find(a)
    const component = components.get(root) ?? { indices: [], distance: 0, x: 0, y: 0, z: 0, faces: 0 }
    component.indices.push(a, b, c)
    const centerY = (position.getY(a) + position.getY(b) + position.getY(c)) / 3
    const centerZ = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3
    component.distance += centerY - (seam.intercept + seam.slope * centerZ)
    component.x += (position.getX(a) + position.getX(b) + position.getX(c)) / 3
    component.y += centerY
    component.z += centerZ
    component.faces += 1
    components.set(root, component)
  }
  const upper: ToothComponent[] = []
  const lower: ToothComponent[] = []
  const makeTooth = (indices: number[], center: THREE.Vector3): ToothComponent => {
    const toothGeometry = geometry.clone()
    toothGeometry.setIndex(indices)
    toothGeometry.clearGroups()
    toothGeometry.addGroup(0, indices.length, 0)
    toothGeometry.computeBoundingBox()
    toothGeometry.computeBoundingSphere()
    return { geometry: toothGeometry, center }
  }
  for (const component of components.values()) {
    const center = new THREE.Vector3(component.x, component.y, component.z).multiplyScalar(1 / component.faces)
    const tooth = makeTooth(component.indices, center)
    ;(component.distance / component.faces >= 0 ? upper : lower).push(tooth)
  }
  return { upper, lower }
}

export function TeethViewer({ patientId, patientName }: { patientId?: string; patientName?: string } = {}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const modelRef = useRef<THREE.Group | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const loadedRef = useRef(false)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [tool, setTool] = useState<Tool>("select")
  const [condition, setCondition] = useState<Condition>("Cavity")
  const [selectedTooth, setSelectedTooth] = useState<number | null>(null)
  const [hoveredTooth, setHoveredTooth] = useState<number | null>(null)
  const [hoverPosition, setHoverPosition] = useState({ x: 0, y: 0 })
  const [markCount, setMarkCount] = useState(0)
  const [removedTeeth, setRemovedTeeth] = useState<number[]>([])
  const [showDentalLegend, setShowDentalLegend] = useState(false)
  const [chartFindings, setChartFindings] = useState<Record<number, string[]>>({})
  const toolRef = useRef<Tool>("select")
  const conditionRef = useRef<Condition>("Cavity")
  const marksRef = useRef<THREE.Group | null>(null)
  const lowerMarksRef = useRef<THREE.Group | null>(null)
  const selectionMarkerRef = useRef<THREE.Mesh | null>(null)
  const focusFrameRef = useRef<number | null>(null)
  const upperJawRef = useRef<THREE.Group | null>(null)
  const lowerJawRef = useRef<THREE.Group | null>(null)
  const [archesSeparated, setArchesSeparated] = useState(false)
  const archSeparationDistanceRef = useRef(0)
  const toothMeshesRef = useRef(new Map<number, THREE.Mesh>())
  const removedToothOriginsRef = useRef(new Map<number, { parent: THREE.Object3D; position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 }>())
  const extractionHandsRef = useRef(new Map<number, THREE.Group>())
  const extractionFramesRef = useRef(new Map<number, number>())
  const chartFindingsRef = useRef<Record<number, string[]>>({})
  const videoRef = useRef<HTMLVideoElement>(null)
  const handCanvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const landmarkerRef = useRef<HandLandmarker | null>(null)
  const handLoopRef = useRef<number | null>(null)
  const pickAtRef = useRef<(x: number, y: number) => number | null>(() => null)
  const lastHandSelectionRef = useRef(0)
  const handEnabledRef = useRef(false)
  const [handEnabled, setHandEnabled] = useState(false)
  const [handStarting, setHandStarting] = useState(false)
  const [handStatus, setHandStatus] = useState("Camera off")
  const [handError, setHandError] = useState("")
  const [pointingIndicator, setPointingIndicator] = useState<{ x: number; y: number } | null>(null)
  const [pointingIndicatorSize, setPointingIndicatorSize] = useState(36)
  const lastIndicatorUpdateRef = useRef(0)
  const [mouthOpen, setMouthOpen] = useState(false)
  const [canOpenMouth, setCanOpenMouth] = useState(false)
  useEffect(() => { toolRef.current = tool }, [tool])
  useEffect(() => { conditionRef.current = condition }, [condition])
  useEffect(() => {
    chartFindingsRef.current = chartFindings
    for (const [toothNumber, toothMesh] of toothMeshesRef.current) {
      const findings = chartFindings[toothNumber] ?? []
      const material = toothMesh.material as THREE.MeshStandardMaterial
      if (findings.length) {
        const color = chartConditionColors[findings[0]] ?? 0xfb7185
        material.emissive.setHex(color)
        material.emissiveIntensity = 0.42
      } else {
        material.emissive.setHex(0x000000)
        material.emissiveIntensity = 0
      }
    }
  }, [chartFindings, loaded])
  useEffect(() => {
    if (!patientId) return
    let cancelled = false
    const loadChartFindings = async () => {
      try {
        const response = await fetch(`/api/dentist/patients/${encodeURIComponent(patientId)}/dental-chart`)
        if (!response.ok) return
        const data = await response.json()
        if (cancelled) return
        const findings: Record<number, string[]> = {}
        for (const entry of data.teeth ?? []) {
          const toothNumber = modelToothNumber(Number(entry.tooth_number))
          if (toothNumber === null || !chartConditionColors[entry.condition]) continue
          findings[toothNumber] ??= []
          if (!findings[toothNumber].includes(entry.condition)) findings[toothNumber].push(entry.condition)
        }
        setChartFindings(findings)
      } catch (error) {
        console.error("Unable to load chart findings for the 3D model", error)
      }
    }
    void loadChartFindings()
    const refresh = () => void loadChartFindings()
    window.addEventListener("dental-chart-updated", refresh)
    return () => { cancelled = true; window.removeEventListener("dental-chart-updated", refresh) }
  }, [patientId])
  useEffect(() => {
    const upper = upperJawRef.current
    const lower = lowerJawRef.current
    if (!upper || !lower) return
    const from = upper.position.x
    const to = archesSeparated ? archSeparationDistanceRef.current : 0
    const lowerFrom = lower.position.x
    const lowerTo = archesSeparated ? -archSeparationDistanceRef.current : 0
    const camera = cameraRef.current
    const controls = controlsRef.current
    const cameraOffset = camera && controls ? camera.position.clone().sub(controls.target) : null
    const cameraTargetOffset = cameraOffset?.clone().multiplyScalar(archesSeparated ? 1.42 : 1 / 1.42) ?? null
    const startedAt = performance.now()
    let frame = 0
    const animateSeparation = (now: number) => {
      const progress = Math.min((now - startedAt) / 550, 1)
      const eased = 1 - (1 - progress) ** 3
      upper.position.x = from + (to - from) * eased
      lower.position.x = lowerFrom + (lowerTo - lowerFrom) * eased
      if (camera && controls && cameraOffset && cameraTargetOffset) {
        camera.position.copy(controls.target).add(cameraOffset.clone().lerp(cameraTargetOffset, eased))
        controls.update()
      }
      upper.updateWorldMatrix(true, true)
      lower.updateWorldMatrix(true, true)
      if (progress < 1) frame = window.requestAnimationFrame(animateSeparation)
    }
    frame = window.requestAnimationFrame(animateSeparation)
    return () => window.cancelAnimationFrame(frame)
  }, [archesSeparated])
  useEffect(() => {
    const jaw = lowerJawRef.current
    if (!jaw) return
    const start = jaw.rotation.x
    // Keep the opening narrow enough that the two dental arches remain visually
    // aligned while still exposing the inner surfaces for inspection.
    const target = mouthOpen ? 0.16 : 0
    const startedAt = performance.now()
    let frame = 0
    const animateJaw = (now: number) => {
      const progress = Math.min((now - startedAt) / 450, 1)
      const eased = 1 - (1 - progress) ** 3
      jaw.rotation.x = start + (target - start) * eased
      if (progress < 1) frame = window.requestAnimationFrame(animateJaw)
    }
    frame = window.requestAnimationFrame(animateJaw)
    return () => window.cancelAnimationFrame(frame)
  }, [mouthOpen, canOpenMouth])
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let disposed = false
    let frame = 0
    let down: { x: number; y: number } | null = null
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x17191d)
    scene.fog = new THREE.Fog(0x17191d, 18, 38)
    const camera = new THREE.PerspectiveCamera(36, host.clientWidth / Math.max(host.clientHeight, 1), 0.01, 1000)
    cameraRef.current = camera
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(host.clientWidth, host.clientHeight)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    renderer.domElement.className = "absolute inset-0 h-full w-full touch-none outline-none"
    renderer.domElement.setAttribute("aria-label", "Interactive 3D teeth model. Drag to rotate, scroll to zoom, and click to select or mark a tooth.")
    host.appendChild(renderer.domElement)
    rendererRef.current = renderer
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x30222a, 2.0))
    const key = new THREE.DirectionalLight(0xfff0dc, 3.4)
    key.position.set(-5, 8, 10)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0x9ebaff, 1.6)
    fill.position.set(6, 2, 4)
    scene.add(fill)
    const rim = new THREE.DirectionalLight(0xffb9c5, 2.4)
    rim.position.set(0, 5, -7)
    scene.add(rim)

    const model = new THREE.Group()
    modelRef.current = model
    scene.add(model)
    const marks = new THREE.Group()
    marksRef.current = marks
    scene.add(marks)
    const loader = new GLTFLoader()
    loader.load("/human_teeth_compatible.glb", (gltf) => {
      if (disposed) {
        gltf.scene.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose()
            for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose()
          }
        })
        return
      }
      const asset = gltf.scene
      const originalBounds = new THREE.Box3().setFromObject(asset)
      const size = originalBounds.getSize(new THREE.Vector3())
      const longestSide = Math.max(size.x, size.y, size.z) || 1
      const modelScale = 7.4 / longestSide
      asset.scale.setScalar(modelScale)
      asset.position.set(0, 0, 0)
      asset.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true
          object.receiveShadow = true
          object.userData.isTeethAsset = object.name.toLowerCase().includes("teeth")
        }
      })
      asset.updateWorldMatrix(true, true)
      const toothObjects: THREE.Mesh[] = []
      asset.traverse((object) => {
        if (object instanceof THREE.Mesh && object.userData.isTeethAsset) toothObjects.push(object)
      })
      const toothBounds = new THREE.Box3()
      toothObjects.forEach((object) => {
        object.geometry.computeBoundingBox()
        if (object.geometry.boundingBox) toothBounds.union(object.geometry.boundingBox)
      })
      const seam = findJawSeam(toothObjects[0].geometry)
      const hingeDepth = toothBounds.min.z + (toothBounds.max.z - toothBounds.min.z) * 0.12
      const hingeHeight = seam.intercept + seam.slope * hingeDepth
      const assetWorldInverse = asset.matrixWorld.clone().invert()
      const upperJaw = new THREE.Group()
      upperJaw.name = "UpperJaw"
      const lowerJaw = new THREE.Group()
      lowerJaw.name = "LowerJaw"
      // The asset's mesh coordinates are offset from its origin. Put the hinge
      // on the jaw seam before moving the lower geometry into hinge-local space.
      lowerJaw.position.set(0, hingeHeight, hingeDepth)
      let splitTeeth = 0
      const sourceMeshes: THREE.Mesh[] = []
      asset.traverse((object) => { if (object instanceof THREE.Mesh) sourceMeshes.push(object) })
      for (const object of sourceMeshes) {
        if (!object.name.toLowerCase().includes("teeth") && !object.name.toLowerCase().includes("gums")) continue
        const relativeTransform = assetWorldInverse.clone().multiply(object.matrixWorld)
        if (object.userData.isTeethAsset) {
          const components = splitTeethByConnectedComponent(object.geometry, seam)
          const upperComponents = components.upper
            .map((component) => ({ ...component, center: component.center.clone().applyMatrix4(relativeTransform) }))
            .sort((a, b) => a.center.x - b.center.x)
          const lowerComponents = components.lower
            .map((component) => ({ ...component, center: component.center.clone().applyMatrix4(relativeTransform) }))
            .sort((a, b) => a.center.x - b.center.x)
          const addTooth = (component: ToothComponent, toothNumber: number, jaw: THREE.Group, isLower: boolean) => {
            const toothMaterial = (Array.isArray(object.material) ? object.material[0] : object.material).clone() as THREE.MeshStandardMaterial
            toothMaterial.emissive.setHex(0x000000)
            toothMaterial.emissiveIntensity = 0
            const initialFinding = chartFindingsRef.current[toothNumber]?.[0]
            if (initialFinding) {
              toothMaterial.emissive.setHex(chartConditionColors[initialFinding] ?? 0xfb7185)
              toothMaterial.emissiveIntensity = 0.42
            }
            const toothMesh = new THREE.Mesh(component.geometry, toothMaterial)
            toothMesh.name = `Tooth_${toothNumber}`
            toothMesh.userData.isTeethAsset = true
            toothMesh.userData.toothNumber = toothNumber
            toothMesh.applyMatrix4(relativeTransform)
            if (isLower) {
              toothMesh.position.y -= hingeHeight
              toothMesh.position.z -= hingeDepth
            }
            toothMesh.castShadow = true
            toothMesh.receiveShadow = true
            jaw.add(toothMesh)
            toothMeshesRef.current.set(toothNumber, toothMesh)
          }
          upperComponents.forEach((component, toothIndex) => {
            const toothNumber = upperTeeth[toothIndex]
            if (toothNumber !== undefined) addTooth(component, toothNumber, upperJaw, false)
          })
          lowerComponents.forEach((component, toothIndex) => {
            const toothNumber = lowerTeeth[toothIndex]
            if (toothNumber !== undefined) addTooth(component, toothNumber, lowerJaw, true)
          })
          splitTeeth += Math.min(upperComponents.length, upperTeeth.length) + Math.min(lowerComponents.length, lowerTeeth.length)
          object.parent?.remove(object)
          object.geometry.dispose()
          continue
        }
        const parts = splitGeometryAtSeam(object.geometry, seam)
        if (!parts) continue
        const upperPart = new THREE.Mesh(parts.upper, object.material)
        upperPart.name = `${object.name}_Upper`
        upperPart.applyMatrix4(relativeTransform)
        upperPart.castShadow = true
        upperPart.receiveShadow = true
        upperJaw.add(upperPart)
        const lowerPart = new THREE.Mesh(parts.lower, object.material)
        lowerPart.name = `${object.name}_Lower`
        lowerPart.applyMatrix4(relativeTransform)
        lowerPart.position.y -= hingeHeight
        lowerPart.position.z -= hingeDepth
        lowerPart.castShadow = true
        lowerPart.receiveShadow = true
        lowerJaw.add(lowerPart)
        object.parent?.remove(object)
        object.geometry.dispose()
      }
      asset.add(upperJaw)
      upperJawRef.current = upperJaw
      if (splitTeeth > 0) {
        upperJaw.add(marks)
        const lowerMarks = new THREE.Group()
        lowerMarks.name = "LowerJawMarks"
        lowerJaw.add(lowerMarks)
        lowerMarksRef.current = lowerMarks
        asset.add(lowerJaw)
        lowerJawRef.current = lowerJaw
        const jawBounds = new THREE.Box3().setFromObject(upperJaw)
        jawBounds.union(new THREE.Box3().setFromObject(lowerJaw))
        archSeparationDistanceRef.current = jawBounds.getSize(new THREE.Vector3()).x * 0.82
        setCanOpenMouth(true)
      }
      model.add(asset)
      asset.updateWorldMatrix(true, true)
      const uncenteredBounds = new THREE.Box3().setFromObject(asset)
      model.position.sub(uncenteredBounds.getCenter(new THREE.Vector3()))
      const normalizedBounds = new THREE.Box3().setFromObject(model)
      const normalizedSize = normalizedBounds.getSize(new THREE.Vector3())
      const target = normalizedBounds.getCenter(new THREE.Vector3())
      const distance = Math.max(normalizedSize.y * 1.85, normalizedSize.x * 1.35, 7.8)
      camera.position.set(target.x, target.y + normalizedSize.y * 0.1, target.z + distance)
      camera.near = Math.max(0.01, distance / 1000)
      camera.far = distance * 30
      camera.lookAt(target)
      camera.updateProjectionMatrix()
      const controls = new OrbitControls(camera, renderer.domElement)
      controls.enableDamping = true
      controls.dampingFactor = 0.075
      controls.zoomToCursor = true
      controls.minDistance = distance * 0.42
      controls.maxDistance = distance * 3.2
      controls.enablePan = true
      controls.target.copy(target)
      controls.update()
      controlsRef.current = controls
      loadedRef.current = true
      setLoaded(true)
    }, undefined, (error) => {
      if (!disposed) {
        console.error("Could not load the Three.js compatible human teeth model", error)
        setLoadError(true)
      }
    })

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    pickAtRef.current = (x, y) => {
      if (!loadedRef.current) return null
      pointer.set(x * 2 - 1, 1 - y * 2)
      raycaster.setFromCamera(pointer, camera)
      const teethMeshes: THREE.Object3D[] = []
      model.traverse((object) => { if (object instanceof THREE.Mesh && object.visible && object.userData.isTeethAsset) teethMeshes.push(object) })
      const hit = raycaster.intersectObjects(teethMeshes, true)[0]
      if (!hit) return null
      const tooth = hit.object.userData.toothNumber as number | undefined
      if (!tooth) return null
      const bounds = new THREE.Box3().setFromObject(model)
      const size = bounds.getSize(new THREE.Vector3())
      setSelectedTooth(tooth)
      if (toolRef.current === "remove") {
        const toothMesh = toothMeshesRef.current.get(tooth)
        if (!toothMesh || removedToothOriginsRef.current.has(tooth)) return tooth
        const parent = toothMesh.parent
        if (!parent) return tooth
        removedToothOriginsRef.current.set(tooth, { parent, position: toothMesh.position.clone(), quaternion: toothMesh.quaternion.clone(), scale: toothMesh.scale.clone() })
        const startPosition = toothMesh.getWorldPosition(new THREE.Vector3())
        scene.attach(toothMesh)
        const controls = controlsRef.current
        if (!controls) return tooth
        const viewDirection = camera.position.clone().sub(controls.target).normalize()
        const viewRight = new THREE.Vector3().crossVectors(camera.up, viewDirection).normalize()
        const viewUp = camera.up.clone().normalize()
        const bounds = new THREE.Box3().setFromObject(model)
        const size = Math.max(bounds.getSize(new THREE.Vector3()).x, 1)
        const targetPosition = startPosition.clone().addScaledVector(viewDirection, size * 0.28).addScaledVector(viewRight, size * 0.2).addScaledVector(viewUp, size * 0.04)
        const hand = new THREE.Group()
        hand.name = `ExtractionHand_${tooth}`
        const skin = new THREE.MeshStandardMaterial({ color: 0xd8a27e, roughness: 0.68 })
        const makePart = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, rotationZ = 0) => {
          const part = new THREE.Mesh(geometry, skin)
          part.position.set(x, y, z)
          part.rotation.z = rotationZ
          hand.add(part)
        }
        makePart(new THREE.CapsuleGeometry(size * 0.045, size * 0.16, 4, 8), 0, -size * 0.04, 0)
        for (let finger = 0; finger < 4; finger += 1) {
          makePart(new THREE.CapsuleGeometry(size * 0.018, size * (finger === 1 ? 0.14 : 0.11), 3, 6), (finger - 1.5) * size * 0.042, size * 0.1, 0)
        }
        makePart(new THREE.CapsuleGeometry(size * 0.02, size * 0.09, 3, 6), -size * 0.105, size * 0.005, 0, -0.85)
        hand.quaternion.copy(camera.quaternion)
        hand.position.copy(targetPosition).addScaledVector(viewUp, -size * 0.12)
        hand.position.addScaledVector(viewUp, -size * 0.25)
        scene.add(hand)
        extractionHandsRef.current.set(tooth, hand)
        const startQuaternion = toothMesh.quaternion.clone()
        const targetQuaternion = startQuaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(viewDirection, Math.PI * 1.4))
        const initialHandPosition = hand.position.clone()
        const targetHandPosition = targetPosition.clone().addScaledVector(viewUp, -size * 0.12)
        const startedAt = performance.now()
        const animateExtraction = (now: number) => {
          const progress = Math.min((now - startedAt) / 1000, 1)
          const eased = 1 - (1 - progress) ** 3
          toothMesh.position.lerpVectors(startPosition, targetPosition, eased)
          toothMesh.quaternion.slerpQuaternions(startQuaternion, targetQuaternion, eased)
          hand.position.lerpVectors(initialHandPosition, targetHandPosition, Math.min(eased * 1.15, 1))
          if (progress < 1) extractionFramesRef.current.set(tooth, window.requestAnimationFrame(animateExtraction))
          else {
            extractionFramesRef.current.delete(tooth)
            setRemovedTeeth((removed) => removed.includes(tooth) ? removed : [...removed, tooth].sort((a, b) => a - b))
          }
        }
        extractionFramesRef.current.set(tooth, window.requestAnimationFrame(animateExtraction))
        if (selectionMarkerRef.current?.userData.toothNumber === tooth) {
          selectionMarkerRef.current.parent?.remove(selectionMarkerRef.current)
          selectionMarkerRef.current = null
        }
        return tooth
      }
      const isMarking = toolRef.current === "mark"
      const color = isMarking ? conditionColors[conditionRef.current] : 0x67e8f9
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(size.x / (isMarking ? 120 : 150), 0.035), 16, 12),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75, roughness: 0.28 })
      )
      const normal = hit.face?.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize()
      const markerRadius = Math.max(size.x / (isMarking ? 120 : 150), 0.035)
      marker.position.copy(hit.point).addScaledVector(normal ?? camera.position.clone().sub(hit.point).normalize(), markerRadius * 0.7)
      const jaw = hit.object.parent
      const markerGroup = jaw === lowerJawRef.current && lowerMarksRef.current ? lowerMarksRef.current : marks
      if (jaw && markerGroup.parent === jaw) marker.position.copy(jaw.worldToLocal(marker.position))
      if (isMarking) {
        marker.userData.condition = conditionRef.current
        marker.userData.tooth = tooth
        marker.userData.toothNumber = tooth
        markerGroup.add(marker)
        setMarkCount((count) => count + 1)
      } else if (selectionMarkerRef.current) {
        const selectionMarker = selectionMarkerRef.current
        if (selectionMarker.parent !== markerGroup) {
          selectionMarker.parent?.remove(selectionMarker)
          markerGroup.add(selectionMarker)
        }
        selectionMarker.position.copy(marker.position)
        for (const material of Array.isArray(selectionMarker.material) ? selectionMarker.material : [selectionMarker.material]) material.dispose()
        selectionMarker.material = marker.material
        marker.geometry.dispose()
        return tooth
      } else {
        selectionMarkerRef.current = marker
        markerGroup.add(marker)
      }
      return tooth
    }
    let lastHoveredTooth: number | null = null
    const onPointerMove = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const x = (event.clientX - rect.left) / rect.width
      const y = (event.clientY - rect.top) / rect.height
      pointer.set(x * 2 - 1, 1 - y * 2)
      raycaster.setFromCamera(pointer, camera)
      const teethMeshes: THREE.Object3D[] = []
      model.traverse((object) => { if (object instanceof THREE.Mesh && object.visible && object.userData.isTeethAsset) teethMeshes.push(object) })
      const hit = raycaster.intersectObjects(teethMeshes, true)[0]
      const tooth = hit?.object.userData.toothNumber as number | undefined
      const nextTooth = tooth ?? null
      if (nextTooth !== lastHoveredTooth) {
        lastHoveredTooth = nextTooth
        setHoveredTooth(nextTooth)
      }
      if (nextTooth !== null) setHoverPosition({ x, y })
    }
    const onPointerLeave = () => {
      lastHoveredTooth = null
      setHoveredTooth(null)
    }
    const onPointerDown = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY } }
    const onPointerUp = (event: PointerEvent) => {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5 || !loadedRef.current) { down = null; return }
      const rect = renderer.domElement.getBoundingClientRect()
      pickAtRef.current((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
      down = null
    }
    renderer.domElement.addEventListener("pointerdown", onPointerDown)
    renderer.domElement.addEventListener("pointerup", onPointerUp)
    renderer.domElement.addEventListener("pointermove", onPointerMove)
    renderer.domElement.addEventListener("pointerleave", onPointerLeave)

    const resizeObserver = new ResizeObserver(() => {
      const width = host.clientWidth
      const height = host.clientHeight
      if (!width || !height) return
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    })
    resizeObserver.observe(host)
    const animate = () => {
      frame = window.requestAnimationFrame(animate)
      controlsRef.current?.update()
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      disposed = true
      loadedRef.current = false
      pickAtRef.current = () => null
      window.cancelAnimationFrame(frame)
      if (focusFrameRef.current !== null) window.cancelAnimationFrame(focusFrameRef.current)
      resizeObserver.disconnect()
      renderer.domElement.removeEventListener("pointerdown", onPointerDown)
      renderer.domElement.removeEventListener("pointerup", onPointerUp)
      renderer.domElement.removeEventListener("pointermove", onPointerMove)
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave)
      controlsRef.current?.dispose()
      controlsRef.current = null
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose()
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            material.map?.dispose()
            material.dispose()
          }
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
      rendererRef.current = null
      modelRef.current = null
      marksRef.current = null
      lowerMarksRef.current = null
      selectionMarkerRef.current = null
      lowerJawRef.current = null
      upperJawRef.current = null
      toothMeshesRef.current.clear()
      cameraRef.current = null
    }
  }, [])

  const stopHandTracking = () => {
    handEnabledRef.current = false
    restoreMediaPipeConsoleFilter?.()
    if (handLoopRef.current !== null) window.cancelAnimationFrame(handLoopRef.current)
    handLoopRef.current = null
    landmarkerRef.current?.close()
    landmarkerRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setHandEnabled(false)
    setHandStarting(false)
    setHandStatus("Camera off")
    setPointingIndicator(null)
  }

  const toggleHandTracking = async () => {
    if (handEnabledRef.current) {
      stopHandTracking()
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setHandError("Camera access needs a secure connection (HTTPS or localhost).")
      return
    }

    handEnabledRef.current = true
    installMediaPipeConsoleFilter()
    setHandError("")
    setHandStarting(true)
    setHandStatus("Requesting camera")
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
      if (!handEnabledRef.current) { stream.getTracks().forEach((track) => track.stop()); return }
      streamRef.current = stream
      const video = videoRef.current
      if (!video) throw new Error("Camera preview is unavailable")
      video.srcObject = stream
      await video.play()
      if (!handEnabledRef.current) { stream.getTracks().forEach((track) => track.stop()); return }

      setHandStatus("Loading hand tracking")
      const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision")
      const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm")
      const landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task" },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      })
      if (!handEnabledRef.current) {
        landmarker.close()
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      landmarkerRef.current = landmarker
      setHandStarting(false)
      setHandEnabled(true)
      setHandStatus("Show one or two hands")

      const connections = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]]
      let previousPalm: { x: number; y: number } | null = null
      let wasPinching = false
      let wasTwoHandsOpen = false
      let wasTwoFingersUp = false
      let previousTimestamp = 0
      let previousVideoTime = -1
      let lastStatus = ""
      let pendingConfirmation = ""
      let confirmationStartedAt = 0
      let completedConfirmation = ""
      const confirmHeldGesture = (key: string, label: string, now: number) => {
        if (pendingConfirmation !== key) {
          pendingConfirmation = key
          confirmationStartedAt = now
          completedConfirmation = ""
        }
        const elapsed = now - confirmationStartedAt
        if (elapsed < 3000) return { confirmed: false, status: `Hold ${label} · ${Math.ceil((3000 - elapsed) / 1000)}s` }
        if (completedConfirmation !== key) {
          completedConfirmation = key
          return { confirmed: true, status: `${label} confirmed` }
        }
        return { confirmed: false, status: `${label} confirmed` }
      }
      const detect = () => {
        if (!handEnabledRef.current) return
        handLoopRef.current = window.requestAnimationFrame(detect)
        const canvas = handCanvasRef.current
        const context = canvas?.getContext("2d")
        if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !canvas || !context || video.currentTime === previousVideoTime) return
        previousVideoTime = video.currentTime
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
        }
        const now = performance.now()
        let result: ReturnType<HandLandmarker["detectForVideo"]>
        try {
          result = landmarker.detectForVideo(video, Math.max(now, previousTimestamp + 1))
        } catch (error) {
          console.error("Hand landmark detection failed", error)
          setHandError(error instanceof Error ? error.message : "Hand landmark detection failed.")
          setHandStatus("Tracking stopped")
          stopHandTracking()
          return
        }
        previousTimestamp = now
        context.clearRect(0, 0, canvas.width, canvas.height)
        const hands = result.landmarks
        if (hands.length === 0) {
          pendingConfirmation = ""
          completedConfirmation = ""
          setPointingIndicator(null)
          previousPalm = null
          wasTwoHandsOpen = false
          wasTwoFingersUp = false
          wasPinching = false
          if (lastStatus !== "Show one or two hands") { lastStatus = "Show one or two hands"; setHandStatus(lastStatus) }
          return
        }

        context.lineWidth = Math.max(2, canvas.width / 220)
        context.strokeStyle = "rgba(125, 211, 252, .9)"
        for (const trackedHand of hands) {
          for (const [start, end] of connections) {
            context.beginPath()
            context.moveTo(trackedHand[start].x * canvas.width, trackedHand[start].y * canvas.height)
            context.lineTo(trackedHand[end].x * canvas.width, trackedHand[end].y * canvas.height)
            context.stroke()
          }
          for (const landmark of trackedHand) {
            context.beginPath()
            context.arc(landmark.x * canvas.width, landmark.y * canvas.height, Math.max(2, canvas.width / 150), 0, Math.PI * 2)
            context.fillStyle = "#fb7185"
            context.fill()
          }
        }

        const isOpenHand = (trackedHand: typeof hands[number]) => [8, 12, 16, 20].every((tip, index) => trackedHand[tip].y < trackedHand[[6, 10, 14, 18][index]].y - 0.025)
        const bothHandsOpen = hands.length >= 2 && isOpenHand(hands[0]) && isOpenHand(hands[1])
        if (bothHandsOpen) {
          setPointingIndicator(null)
          previousPalm = null
          wasPinching = false
          const confirmation = confirmHeldGesture("open-mouth", "Open hands", now)
          if (confirmation.confirmed && canOpenMouth) setMouthOpen((open) => !open)
          wasTwoHandsOpen = true
          const gesture = canOpenMouth ? confirmation.status : "Mouth opening unavailable"
          if (gesture !== lastStatus) { lastStatus = gesture; setHandStatus(gesture) }
          return
        }
        wasTwoHandsOpen = false
        const hand = hands[0]
        const extended = [8, 12, 16, 20].map((tip, index) => hand[tip].y < hand[[6, 10, 14, 18][index]].y - 0.025)
        const extendedCount = extended.filter(Boolean).length
        const indexAndMiddleUp = extended[0] && extended[1] && !extended[2] && !extended[3]
        const pinch = Math.hypot(hand[4].x - hand[8].x, hand[4].y - hand[8].y) < 0.075
        const middleThumbDistance = Math.hypot(hand[4].x - hand[12].x, hand[4].y - hand[12].y)
        const palmScale = Math.hypot(hand[0].x - hand[9].x, hand[0].y - hand[9].y)
        const middleThumbPinch = middleThumbDistance < Math.max(0.035, palmScale * 0.35)
        const pointingWithMiddleThumbPinch = extended[0] && !extended[1] && middleThumbPinch
        let gesture: string = "Hand detected"
        if (indexAndMiddleUp) {
          setPointingIndicator(null)
          wasPinching = false
          previousPalm = null
          const confirmation = confirmHeldGesture("split-jaws", "Two fingers", now)
          if (confirmation.confirmed && upperJawRef.current && lowerJawRef.current) {
            setArchesSeparated((separated) => !separated)
          }
          wasTwoFingersUp = true
          gesture = confirmation.status
        } else if (toolRef.current === "remove" && pointingWithMiddleThumbPinch) {
          setPointingIndicator({ x: 1 - hand[8].x, y: hand[8].y })
          wasTwoFingersUp = false
          previousPalm = null
          pendingConfirmation = ""
          completedConfirmation = ""
          gesture = "Point at a tooth and pinch middle finger to thumb to remove it"
          if (!wasPinching) pickAtRef.current(1 - hand[8].x, hand[8].y)
          wasPinching = true
        } else if (pinch && toolRef.current !== "remove") {
          setPointingIndicator(null)
          wasTwoFingersUp = false
          previousPalm = null
          pendingConfirmation = ""
          completedConfirmation = ""
          gesture = "Pinching"
          if (!wasPinching) pickAtRef.current(1 - (hand[4].x + hand[8].x) / 2, (hand[4].y + hand[8].y) / 2)
          wasPinching = true
        } else if (pinch && toolRef.current === "remove") {
          pendingConfirmation = ""
          completedConfirmation = ""
          wasTwoFingersUp = false
          wasPinching = false
          previousPalm = null
          gesture = "Point with index, then pinch middle finger to thumb"
        } else if (extended[0] && extendedCount === 1) {
          pendingConfirmation = ""
          completedConfirmation = ""
          wasTwoFingersUp = false
          wasPinching = false
          gesture = "Pointing"
          previousPalm = null
          if (now - lastIndicatorUpdateRef.current > 30) {
            setPointingIndicator({ x: 1 - hand[8].x, y: hand[8].y })
            lastIndicatorUpdateRef.current = now
          }
          if (toolRef.current !== "remove" && now - lastHandSelectionRef.current > 100) {
            const tooth = pickAtRef.current(1 - hand[8].x, hand[8].y)
            if (tooth) lastHandSelectionRef.current = now
          }
        } else if (extendedCount === 4) {
          pendingConfirmation = ""
          completedConfirmation = ""
          setPointingIndicator(null)
          wasTwoFingersUp = false
          wasPinching = false
          gesture = "Open hand · rotate"
          const palm = { x: 1 - hand[9].x, y: hand[9].y }
          if (previousPalm && controlsRef.current) {
            controlsRef.current.rotateLeft((palm.x - previousPalm.x) * 3.2)
            controlsRef.current.rotateUp((palm.y - previousPalm.y) * 2.4)
            controlsRef.current.update()
          }
          previousPalm = palm
        } else {
          pendingConfirmation = ""
          completedConfirmation = ""
          setPointingIndicator(null)
          wasTwoFingersUp = false
          wasPinching = false
          previousPalm = null
        }
        if (gesture !== lastStatus) { lastStatus = gesture; setHandStatus(gesture) }
      }
      detect()
    } catch (error) {
      stopHandTracking()
      setHandError(error instanceof Error ? error.message : "Could not start hand tracking.")
      setHandStatus("Camera unavailable")
    }
  }

  useEffect(() => () => {
    handEnabledRef.current = false
    restoreMediaPipeConsoleFilter?.()
    if (handLoopRef.current !== null) window.cancelAnimationFrame(handLoopRef.current)
    landmarkerRef.current?.close()
    streamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  const zoom = (factor: number) => {
    const camera = cameraRef.current
    const controls = controlsRef.current
    if (!camera || !controls) return
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
    controls.update()
  }

  const focusModelTooth = (toothNumber: number) => {
    const tooth = toothMeshesRef.current.get(toothNumber)
    const camera = cameraRef.current
    const controls = controlsRef.current
    if (!tooth || !camera || !controls) return
    if (focusFrameRef.current !== null) window.cancelAnimationFrame(focusFrameRef.current)
    tooth.updateWorldMatrix(true, false)
    const bounds = new THREE.Box3().setFromObject(tooth)
    const center = bounds.getCenter(new THREE.Vector3())
    const toothSize = bounds.getSize(new THREE.Vector3())
    const viewDirection = camera.position.clone().sub(controls.target).normalize()
    const distance = Math.max(toothSize.length() * 3.2, 1.8)
    const startPosition = camera.position.clone()
    const startTarget = controls.target.clone()
    const targetPosition = center.clone().addScaledVector(viewDirection, distance)
    const startedAt = performance.now()
    const animateFocus = (now: number) => {
      const progress = Math.min((now - startedAt) / 420, 1)
      const eased = 1 - (1 - progress) ** 3
      camera.position.lerpVectors(startPosition, targetPosition, eased)
      controls.target.lerpVectors(startTarget, center, eased)
      controls.update()
      if (progress < 1) focusFrameRef.current = window.requestAnimationFrame(animateFocus)
      else focusFrameRef.current = null
    }
    focusFrameRef.current = window.requestAnimationFrame(animateFocus)
  }

  const reset = () => {
    for (const [toothNumber, origin] of removedToothOriginsRef.current) {
      const extractionFrame = extractionFramesRef.current.get(toothNumber)
      if (extractionFrame !== undefined) window.cancelAnimationFrame(extractionFrame)
      extractionFramesRef.current.delete(toothNumber)
      const toothMesh = toothMeshesRef.current.get(toothNumber)
      if (!toothMesh) continue
      origin.parent.attach(toothMesh)
      toothMesh.position.copy(origin.position)
      toothMesh.quaternion.copy(origin.quaternion)
      toothMesh.scale.copy(origin.scale)
      extractionHandsRef.current.get(toothNumber)?.traverse((object) => {
        if (object instanceof THREE.Mesh) { object.geometry.dispose(); object.material.dispose() }
      })
      extractionHandsRef.current.get(toothNumber)?.parent?.remove(extractionHandsRef.current.get(toothNumber)!)
    }
    removedToothOriginsRef.current.clear()
    extractionHandsRef.current.clear()
    setRemovedTeeth([])
    const camera = cameraRef.current
    const controls = controlsRef.current
    const bounds = modelRef.current ? new THREE.Box3().setFromObject(modelRef.current) : null
    if (!camera || !controls || !bounds) return
    const size = bounds.getSize(new THREE.Vector3())
    const target = bounds.getCenter(new THREE.Vector3())
    const distance = Math.max(size.y * 1.85, size.x * 1.35, 7.8)
    camera.position.set(target.x, target.y + size.y * 0.1, target.z + distance)
    camera.up.set(0, 1, 0)
    controls.target.copy(target)
    controls.update()
    setMouthOpen(false)
    setSelectedTooth(null)
    let hadMarks = false
    for (const group of [marksRef.current, lowerMarksRef.current]) {
      if (!group) continue
      hadMarks = hadMarks || group.children.length > 0
      group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose()
        }
      })
      group.clear()
    }
    selectionMarkerRef.current = null
    if (hadMarks) {
      setMarkCount(0)
    }
  }

  const toggleFullscreen = () => {
    const element = hostRef.current?.parentElement
    if (!element) return
    if (document.fullscreenElement) void document.exitFullscreen()
    else void element.requestFullscreen()
  }

  const toolButton = (value: Tool, label: string, icon: ReactNode) => (
    <button
      type="button"
      onClick={() => {
        setTool(value)
      }}
      aria-label={label}
      aria-pressed={tool === value}
      title={label}
      className={`grid size-11 place-items-center rounded-xl transition ${tool === value ? "bg-rose-500 text-white shadow-lg shadow-rose-950/25" : "text-slate-200 hover:bg-white/10"}`}
    >{icon}</button>
  )

  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-[#17191d] shadow-[0_20px_70px_-38px_rgba(15,23,42,.55)]">
    {patientId && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#202227] px-4 py-3 text-xs sm:px-5">
      <div><span className="font-semibold text-white">{patientName || "Patient"}</span><span className="mx-2 text-slate-500">·</span><span className="text-slate-400">PID-{patientId.slice(-8).toUpperCase()}</span></div>
    </div>}
    <div className="relative h-[min(72vh,860px)] min-h-[560px] w-full bg-[radial-gradient(ellipse_at_50%_42%,#34353a_0%,#222429_44%,#17191d_100%)] max-sm:h-[70vh] max-sm:min-h-[460px]">
      <div ref={hostRef} className="absolute inset-0" />
      {hoveredTooth !== null && <div aria-live="polite" className="pointer-events-none absolute z-10 max-w-52 rounded-xl border border-white/15 bg-[#101216]/95 px-3 py-2 shadow-xl backdrop-blur-md" style={{ left: `${Math.min(hoverPosition.x * 100, 72)}%`, top: `${Math.min(hoverPosition.y * 100, 78)}%` }}>
        <p className="text-[11px] font-semibold text-white">Tooth {hoveredTooth}</p>
        {chartFindings[hoveredTooth]?.length ? <ul className="mt-1.5 space-y-1">{chartFindings[hoveredTooth].map((finding) => <li key={finding} className="flex items-center gap-2 text-[10px] leading-tight text-slate-200"><span className="size-2 shrink-0 rounded-sm" style={{ backgroundColor: `#${chartConditionColors[finding].toString(16).padStart(6, "0")}` }} />{chartConditionLabels[finding] ?? finding}</li>)}</ul> : <p className="mt-1 text-[10px] text-slate-400">No dental chart marking</p>}
      </div>}
      {handEnabled && pointingIndicator && <div aria-hidden="true" className="pointer-events-none absolute z-10 rounded-full border-2 border-white bg-rose-500/40 shadow-[0_0_0_2px_rgba(244,63,94,.8),0_0_18px_rgba(244,63,94,.8)]" style={{ left: `${pointingIndicator.x * 100}%`, top: `${pointingIndicator.y * 100}%`, width: pointingIndicatorSize, height: pointingIndicatorSize, transform: "translate(-50%, -50%)" }}><span className="absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" /></div>}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/35 to-transparent" />
      <div className="absolute left-4 top-4 z-20 flex items-start gap-2 sm:left-5 sm:top-5">
      <div className="flex flex-col gap-1 rounded-2xl border border-white/10 bg-[#101216]/85 p-1.5 shadow-xl backdrop-blur-md">
        <div className="mb-1 border-b border-white/10 px-1 pb-1 text-center text-[9px] font-semibold uppercase tracking-[.17em] text-slate-400">Tools</div>
        {toolButton("select", "Select a tooth", <MousePointer2 className="size-[19px]" />)}
        {toolButton("mark", "Mark a tooth condition", <Brush className="size-[19px]" />)}
        {toolButton("remove", "Remove a tooth from the 3D simulation", <Trash2 className="size-[19px]" />)}
        <div className="my-1 border-t border-white/10" />
        <button type="button" onClick={() => setMouthOpen((open) => !open)} disabled={!loaded || !canOpenMouth} aria-pressed={mouthOpen} className={`grid size-11 place-items-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-40 ${mouthOpen ? "bg-sky-500 text-white" : "text-slate-200 hover:bg-white/10"}`} title={mouthOpen ? "Close mouth" : "Open mouth"} aria-label={mouthOpen ? "Close mouth" : "Open mouth"}>{mouthOpen ? <ChevronUp className="size-[19px]" /> : <ChevronDown className="size-[19px]" />}</button>
        <button type="button" onClick={() => setArchesSeparated((separated) => !separated)} disabled={!loaded} aria-pressed={archesSeparated} className={`grid size-11 place-items-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-40 ${archesSeparated ? "bg-violet-500 text-white" : "text-slate-200 hover:bg-white/10"}`} title={archesSeparated ? "Rejoin upper and lower jaws" : "Separate upper and lower jaws"} aria-label={archesSeparated ? "Rejoin upper and lower jaws" : "Separate upper and lower jaws"}><MoveHorizontal className="size-[19px]" /></button>
        <button type="button" onClick={() => zoom(0.82)} className="grid size-11 place-items-center rounded-xl text-slate-200 transition hover:bg-white/10" title="Zoom in" aria-label="Zoom in"><ZoomIn className="size-[19px]" /></button>
        <button type="button" onClick={() => zoom(1.22)} className="grid size-11 place-items-center rounded-xl text-slate-200 transition hover:bg-white/10" title="Zoom out" aria-label="Zoom out"><ZoomOut className="size-[19px]" /></button>
        <button type="button" onClick={reset} className="grid size-11 place-items-center rounded-xl text-slate-200 transition hover:bg-white/10" title="Reset view and clear marks" aria-label="Reset view and clear marks"><RotateCcw className="size-[18px]" /></button>
        <button type="button" onClick={toggleFullscreen} className="grid size-11 place-items-center rounded-xl text-slate-200 transition hover:bg-white/10" title="Toggle fullscreen" aria-label="Toggle fullscreen"><Expand className="size-[18px]" /></button>
        <div className="my-1 border-t border-white/10" />
        <button type="button" onClick={() => setShowDentalLegend((visible) => !visible)} aria-expanded={showDentalLegend} className={`grid size-11 place-items-center rounded-xl transition ${showDentalLegend ? "bg-sky-500 text-white" : "text-slate-200 hover:bg-white/10"}`} title="Toggle dental chart legend" aria-label="Toggle dental chart legend"><List className="size-[19px]" /></button>
      </div>
      {showDentalLegend && <aside aria-label="Dental chart condition legend" className="w-52 max-h-[min(70vh,620px)] overflow-y-auto rounded-2xl border border-white/10 bg-[#101216]/95 p-3 shadow-2xl backdrop-blur-md">
        <h2 className="mb-2 border-b border-white/10 pb-2 text-[10px] font-semibold uppercase tracking-[.14em] text-slate-300">Dental chart legend</h2>
        <ul className="space-y-1.5">
          {Object.entries(chartConditionLabels).map(([key, label]) => <li key={key} className="flex items-center gap-2 text-[10px] leading-tight text-slate-200"><span className="size-2.5 shrink-0 rounded-sm border border-white/20" style={{ backgroundColor: `#${chartConditionColors[key].toString(16).padStart(6, "0")}` }} />{label}</li>)}
        </ul>
      </aside>}
      </div>

      <div className="absolute right-4 top-4 flex items-center gap-2 rounded-full border border-white/10 bg-[#101216]/75 px-3 py-2 text-[11px] text-slate-300 backdrop-blur-md sm:right-5 sm:top-5">
        <span className={`size-1.5 rounded-full ${loaded ? "bg-emerald-400" : loadError ? "bg-rose-400" : "animate-pulse bg-amber-300"}`} />
        {loaded ? mouthOpen ? "Mouth open · drag to inspect" : "3D model ready" : loadError ? "Model failed to load" : "Loading teeth model"}
      </div>
      <button type="button" onClick={() => void toggleHandTracking()} aria-pressed={handEnabled} className="absolute right-4 top-[3.65rem] inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#101216]/80 px-3 py-2 text-[11px] font-medium text-slate-200 backdrop-blur-md transition hover:border-rose-300/40 hover:text-white sm:right-5">
        {handEnabled ? <CameraOff className="size-3.5 text-rose-300" /> : <Hand className="size-3.5 text-sky-200" />}
        {handStarting ? "Cancel hand setup" : handEnabled ? "Turn hand control off" : "Control with hand"}
      </button>

      {(handEnabled || handStarting) && <div className="absolute right-4 top-[6.7rem] w-40 overflow-hidden rounded-xl border border-white/15 bg-[#101216]/90 shadow-xl backdrop-blur-md sm:right-5 sm:w-48">
        <div className="relative aspect-[4/3] bg-black/50">
          <video ref={videoRef} muted playsInline className="absolute inset-0 size-full object-cover [transform:scaleX(-1)]" />
          <canvas ref={handCanvasRef} className="pointer-events-none absolute inset-0 size-full object-cover [transform:scaleX(-1)]" />
          {handStarting && <div className="absolute inset-0 grid place-items-center bg-black/40 text-[10px] text-white"><LoaderCircle className="mr-1 inline size-3 animate-spin" />Starting camera</div>}
        </div>
        <div className="px-2.5 py-2">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold text-white"><span className="size-1.5 rounded-full bg-emerald-400" />{handStatus}</p>
          <p className="mt-1 text-[9px] leading-snug text-slate-400">Select a tool first. To remove a tooth: choose Remove, point at it with your index finger, then press your middle finger to your thumb. Hold two fingers for 3 seconds to split the jaws · hold both hands open for 3 seconds to toggle the mouth · move one open hand to rotate</p>
          <label className="mt-2 flex items-center gap-2 text-[9px] text-slate-300">Pointer size <input type="range" min="16" max="72" step="4" value={pointingIndicatorSize} onChange={(event) => setPointingIndicatorSize(Number(event.target.value))} aria-label="Pointing indicator size" className="h-1 min-w-0 flex-1 accent-rose-400" /><span className="w-7 text-right tabular-nums">{pointingIndicatorSize}px</span></label>
        </div>
      </div>}
      {handError && <div role="alert" className="absolute right-4 top-[6.7rem] max-w-64 rounded-xl border border-rose-300/20 bg-[#101216]/95 p-3 text-[10px] text-rose-100 shadow-xl sm:right-5"><p>{handError}</p><button type="button" onClick={() => setHandError("")} className="mt-1 font-medium text-white underline underline-offset-2">Dismiss</button></div>}

      {!loaded && !loadError && <div className="pointer-events-none absolute inset-0 grid place-items-center text-slate-200"><div className="flex items-center gap-3 rounded-full border border-white/10 bg-black/35 px-4 py-3 text-sm backdrop-blur"><LoaderCircle className="size-4 animate-spin text-rose-300" /> Loading human_teeth.glb</div></div>}
      {loadError && <div className="pointer-events-none absolute inset-0 grid place-items-center text-center text-slate-200"><div className="max-w-sm rounded-2xl border border-rose-300/20 bg-black/50 p-5 backdrop-blur"><p className="font-medium">The teeth model could not be loaded.</p><p className="mt-2 text-sm text-slate-400">Check that <code className="text-rose-200">public/human_teeth.glb</code> is present.</p></div></div>}

      <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3 sm:bottom-5 sm:left-5 sm:right-5">
        <div className="rounded-xl border border-white/10 bg-[#101216]/72 px-3.5 py-2.5 text-[11px] text-slate-300 backdrop-blur-md sm:text-xs">
          <span className="font-medium text-white">{tool === "select" ? "Select mode" : tool === "remove" ? "Remove tooth · point and pinch" : `Mark mode · ${condition}`}</span>
          <span className="mx-2 text-slate-600">/</span>Drag to rotate · Scroll to zoom
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#101216]/72 px-3 py-2 text-[11px] text-slate-300 backdrop-blur-md sm:text-xs">
          <span className="hidden text-slate-400 sm:inline">Marks</span><span className="font-semibold text-white">{markCount}</span>
        </div>
      </div>
    </div>


    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-white/10 bg-[#202227] px-4 py-3.5 sm:px-5">
      <div className="flex min-w-[180px] items-center gap-3">
        <div className="grid size-9 place-items-center rounded-xl bg-white/8 text-rose-200"><span className="text-sm font-semibold">{selectedTooth ?? "—"}</span></div>
        <div><p className="text-xs font-medium text-white">{selectedTooth ? `Tooth ${selectedTooth}` : "No tooth selected"}</p><p className="mt-0.5 text-[10px] text-slate-400">{selectedTooth && chartFindings[selectedTooth]?.length ? `Chart: ${chartFindings[selectedTooth].map((finding) => chartConditionLabels[finding] ?? finding).join(", ")}` : tool === "mark" ? `${condition} mark will be added on click` : tool === "remove" ? "Click a tooth to remove it from this view" : "Click a tooth on the model to select it"}</p></div>
      </div>
      {removedTeeth.length > 0 && <button type="button" onClick={() => { for (const tooth of removedTeeth) { const extractionFrame = extractionFramesRef.current.get(tooth); if (extractionFrame !== undefined) window.cancelAnimationFrame(extractionFrame); extractionFramesRef.current.delete(tooth); const origin = removedToothOriginsRef.current.get(tooth); const mesh = toothMeshesRef.current.get(tooth); if (origin && mesh) { origin.parent.attach(mesh); mesh.position.copy(origin.position); mesh.quaternion.copy(origin.quaternion); mesh.scale.copy(origin.scale) } const hand = extractionHandsRef.current.get(tooth); hand?.traverse((object) => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); object.material.dispose() } }); hand?.parent?.remove(hand); removedToothOriginsRef.current.delete(tooth); extractionHandsRef.current.delete(tooth) } setRemovedTeeth([]) }} className="rounded-lg border border-white/15 px-3 py-2 text-[11px] font-medium text-slate-200 transition hover:bg-white/10">Restore {removedTeeth.length} removed {removedTeeth.length === 1 ? "tooth" : "teeth"}</button>}
      <div className="flex flex-wrap items-center gap-1.5">
        {(["Healthy", "Cavity", "Plaque", "Sensitive"] as const).map((item) => <button key={item} type="button" onClick={() => { setCondition(item); setTool("mark") }} aria-pressed={condition === item} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-medium transition sm:text-[11px] ${condition === item ? "border-white/25 bg-white/10 text-white" : "border-white/8 text-slate-400 hover:border-white/20 hover:text-slate-200"}`}><span className="size-1.5 rounded-full" style={{ backgroundColor: `#${conditionColors[item].toString(16).padStart(6, "0")}` }} />{item}</button>)}
      </div>
      <a href="https://sketchfab.com/3d-models/human-teeth-c4c569f0e08948e2a572007a7a5726f2" target="_blank" rel="noreferrer" className="text-[10px] text-slate-500 transition hover:text-slate-300">Model by Alexander Antipov · CC BY 4.0</a>
    </div>

  </section>
}
