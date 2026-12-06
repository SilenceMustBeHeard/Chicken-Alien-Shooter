
"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react"
import type { Player } from "@/lib/game/types"

export type MobileControlRole = "joystick" | "shoot"

type PointerPosition = {
  x: number
  y: number
}

type ActivePointer = {
  role: MobileControlRole
  origin: PointerPosition
}

export type UseMobileControlsOptions = {
  canvasRef: RefObject<HTMLCanvasElement | null>
  playerRef: RefObject<Player | null>
  enabled: boolean
  onStun: () => void
  onCharge: () => void
}

const MAX_JOYSTICK_DISTANCE = 58

export function useMobileControls(options: UseMobileControlsOptions) {
  const {
    canvasRef,
    playerRef,
    enabled,
    onStun,
    onCharge,
  } = options

  const [isMobile, setIsMobile] = useState(false)
  const [orientationWarning, setOrientationWarning] = useState(false)

  const [joystickActive, setJoystickActive] = useState(false)
  const [joystickPos, setJoystickPos] = useState({ x: 0, y: 0 })
  const [joystickOrigin, setJoystickOrigin] =
    useState<PointerPosition | null>(null)

  const [shootButtonPressed, setShootButtonPressed] = useState(false)
  const [aimAngle, setAimAngle] = useState(0)
  const [aimActive, setAimActive] = useState(false)
  const [aimPointerPos, setAimPointerPos] =
    useState<PointerPosition | null>(null)

  const activePointersRef = useRef<Map<number, ActivePointer>>(new Map())

  const resetControls = useCallback(() => {
    activePointersRef.current.clear()

    setJoystickActive(false)
    setJoystickPos({ x: 0, y: 0 })
    setJoystickOrigin(null)

    setShootButtonPressed(false)
    setAimActive(false)
    setAimPointerPos(null)
  }, [])

  // Detect touch-capable devices.
  useEffect(() => {
    const detectMobile = () => {
      setIsMobile(
        navigator.maxTouchPoints > 0 ||
        "ontouchstart" in window
      )
    }

    detectMobile()
  }, [])

  // Monitor device orientation.
  useEffect(() => {
    if (!isMobile) return

    const checkOrientation = () => {
      setOrientationWarning(
        window.innerHeight > window.innerWidth
      )
    }

    checkOrientation()

    window.addEventListener("resize", checkOrientation)
    window.addEventListener("orientationchange", checkOrientation)

    return () => {
      window.removeEventListener("resize", checkOrientation)
      window.removeEventListener("orientationchange", checkOrientation)
    }
  }, [isMobile])

  // Release all active controls when gameplay stops.
  useEffect(() => {
    if (!enabled) {
      resetControls()
    }
  }, [enabled, resetControls])

  // Convert viewport coordinates into actual game-world coordinates.
  const updateAim = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    const player = playerRef.current

    if (!canvas || !player) return

    const rect = canvas.getBoundingClientRect()

    if (!rect.width || !rect.height) return

    const x = Math.max(
      0,
      Math.min(
        canvas.width,
        ((clientX - rect.left) / rect.width) * canvas.width
      )
    )

    const y = Math.max(
      0,
      Math.min(
        canvas.height,
        ((clientY - rect.top) / rect.height) * canvas.height
      )
    )

    setAimAngle(
      Math.atan2(y - player.y, x - player.x)
    )
  }, [canvasRef, playerRef])

  const handlePointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!enabled || !isMobile) return

      e.preventDefault()

      const layer = e.currentTarget
      const rect = layer.getBoundingClientRect()

      const existingPointers = activePointersRef.current

      const role: MobileControlRole =
        e.clientX < rect.left + rect.width / 2
          ? "joystick"
          : "shoot"

      // One pointer per control zone.
      const roleAlreadyActive = Array.from(
        existingPointers.values()
      ).some((pointer) => pointer.role === role)

      if (roleAlreadyActive) return

      try {
        layer.setPointerCapture(e.pointerId)
      } catch {
        // Pointer may already have been released.
      }

      const origin = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      }

      existingPointers.set(e.pointerId, {
        role,
        origin,
      })

      if (role === "joystick") {
        setJoystickOrigin(origin)
        setJoystickActive(true)
        setJoystickPos({ x: 0, y: 0 })
      } else {
        setShootButtonPressed(true)
        setAimActive(true)
        setAimPointerPos(origin)
        updateAim(e.clientX, e.clientY)
      }
    },
    [enabled, isMobile, updateAim]
  )

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const pointer = activePointersRef.current.get(e.pointerId)

      if (!pointer) return

      e.preventDefault()

      const rect = e.currentTarget.getBoundingClientRect()

      if (pointer.role === "joystick") {
        const dx = e.clientX - (pointer.origin.x + rect.left)
        const dy = e.clientY - (pointer.origin.y + rect.top)

        const distance = Math.sqrt(dx * dx + dy * dy)

        if (distance > 0.5) {
          const normalizedDistance = Math.min(
            distance,
            MAX_JOYSTICK_DISTANCE
          ) / MAX_JOYSTICK_DISTANCE

          setJoystickPos({
            x: (dx / distance) * normalizedDistance,
            y: (dy / distance) * normalizedDistance,
          })
        } else {
          setJoystickPos({ x: 0, y: 0 })
        }
      } else {
        setAimPointerPos({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        })

        updateAim(e.clientX, e.clientY)
      }
    },
    [updateAim]
  )

  const finishPointer = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const pointer = activePointersRef.current.get(e.pointerId)

      if (!pointer) return

      activePointersRef.current.delete(e.pointerId)

      if (pointer.role === "joystick") {
        setJoystickActive(false)
        setJoystickPos({ x: 0, y: 0 })
        setJoystickOrigin(null)
      } else {
        setShootButtonPressed(false)
        setAimActive(false)
        setAimPointerPos(null)
      }

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId)
        }
      } catch {
        // Pointer capture may already be released.
      }
    },
    []
  )

  const handlePointerUp = finishPointer
  const handlePointerCancel = finishPointer

  return {
    isMobile,
    orientationWarning,

    joystickActive,
    joystickPos,
    joystickOrigin,

    shootButtonPressed,
    aimAngle,
    aimActive,
    aimPointerPos,

    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,

    resetControls,

    triggerStun: onStun,
    triggerCharge: onCharge,
  }
}
