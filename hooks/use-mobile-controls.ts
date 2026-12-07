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

export type MobileControlRole = "move" | "aim"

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
const MAX_AIM_DISTANCE = 52
const AIM_DEADZONE = 6

export function useMobileControls(options: UseMobileControlsOptions) {
  const { enabled, onStun, onCharge } = options

  const [isMobile, setIsMobile] = useState(false)
  const [orientationWarning, setOrientationWarning] = useState(false)

  const [joystickActive, setJoystickActive] = useState(false)
  const [joystickPos, setJoystickPos] = useState({ x: 0, y: 0 })
  const [joystickOrigin, setJoystickOrigin] =
    useState<PointerPosition | null>(null)

  const [shootButtonPressed, setShootButtonPressed] = useState(false)
  const [aimAngle, setAimAngle] = useState(0)
  const [aimActive, setAimActive] = useState(false)
  const [aimJoystickPos, setAimJoystickPos] = useState({ x: 0, y: 0 })

  const activePointersRef = useRef<Map<number, ActivePointer>>(new Map())

  const resetControls = useCallback(() => {
    activePointersRef.current.clear()

    setJoystickActive(false)
    setJoystickPos({ x: 0, y: 0 })
    setJoystickOrigin(null)

    setShootButtonPressed(false)
    setAimActive(false)
    setAimJoystickPos({ x: 0, y: 0 })
  }, [])

  useEffect(() => {
    const detectMobile = () => {
      setIsMobile(
        navigator.maxTouchPoints > 0 ||
        "ontouchstart" in window
      )
    }

    detectMobile()
  }, [])

  useEffect(() => {
    if (!isMobile) return

    const checkOrientation = () => {
      setOrientationWarning(window.innerHeight > window.innerWidth)
    }

    checkOrientation()

    window.addEventListener("resize", checkOrientation)
    window.addEventListener("orientationchange", checkOrientation)

    return () => {
      window.removeEventListener("resize", checkOrientation)
      window.removeEventListener("orientationchange", checkOrientation)
    }
  }, [isMobile])

  useEffect(() => {
    if (!enabled) {
      resetControls()
    }
  }, [enabled, resetControls])

  const updateAimVector = useCallback((dx: number, dy: number) => {
    const distance = Math.sqrt(dx * dx + dy * dy)

    if (distance <= AIM_DEADZONE) {
      setAimJoystickPos({ x: 0, y: 0 })
      return
    }

    const normalizedDistance =
      Math.min(distance, MAX_AIM_DISTANCE) / MAX_AIM_DISTANCE

    const normalizedX = dx / distance
    const normalizedY = dy / distance

    setAimJoystickPos({
      x: normalizedX * normalizedDistance,
      y: normalizedY * normalizedDistance,
    })

    setAimAngle(Math.atan2(dy, dx))
  }, [])

  const handlePointerDown = useCallback(
    (
      e: PointerEvent<HTMLDivElement>,
      role: MobileControlRole
    ) => {
      if (!enabled || !isMobile) return

      e.preventDefault()

      const element = e.currentTarget
      const rect = element.getBoundingClientRect()
      const activePointers = activePointersRef.current

      const roleAlreadyActive = Array.from(
        activePointers.values()
      ).some((pointer) => pointer.role === role)

      if (roleAlreadyActive) return

      try {
        element.setPointerCapture(e.pointerId)
      } catch {
        // Pointer may already have been released.
      }

      if (role === "move") {
        const origin = {
          x: e.clientX,
          y: e.clientY,
        }

        activePointers.set(e.pointerId, {
          role,
          origin,
        })

        setJoystickOrigin({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        })

        setJoystickActive(true)
        setJoystickPos({ x: 0, y: 0 })
        return
      }

      // Aim joystick always uses the fixed center of its control pad.
      const origin = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      }

      activePointers.set(e.pointerId, {
        role,
        origin,
      })

      setAimActive(true)
      setShootButtonPressed(true)

      updateAimVector(
        e.clientX - origin.x,
        e.clientY - origin.y
      )
    },
    [enabled, isMobile, updateAimVector]
  )

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const pointer = activePointersRef.current.get(e.pointerId)

      if (!pointer) return

      e.preventDefault()

      const dx = e.clientX - pointer.origin.x
      const dy = e.clientY - pointer.origin.y

      if (pointer.role === "move") {
        const distance = Math.sqrt(dx * dx + dy * dy)

        if (distance <= 0.5) {
          setJoystickPos({ x: 0, y: 0 })
          return
        }

        const normalizedDistance =
          Math.min(distance, MAX_JOYSTICK_DISTANCE) /
          MAX_JOYSTICK_DISTANCE

        setJoystickPos({
          x: (dx / distance) * normalizedDistance,
          y: (dy / distance) * normalizedDistance,
        })

        return
      }

      updateAimVector(dx, dy)
    },
    [updateAimVector]
  )

  const finishPointer = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const pointer = activePointersRef.current.get(e.pointerId)

      if (!pointer) return

      activePointersRef.current.delete(e.pointerId)

      if (pointer.role === "move") {
        setJoystickActive(false)
        setJoystickPos({ x: 0, y: 0 })
        setJoystickOrigin(null)
      } else {
        setShootButtonPressed(false)
        setAimActive(false)
        setAimJoystickPos({ x: 0, y: 0 })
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

  const handleMovePointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      handlePointerDown(e, "move")
    },
    [handlePointerDown]
  )

  const handleAimPointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      handlePointerDown(e, "aim")
    },
    [handlePointerDown]
  )

  return {
    isMobile,
    orientationWarning,

    joystickActive,
    joystickPos,
    joystickOrigin,

    shootButtonPressed,
    aimAngle,
    aimActive,
    aimJoystickPos,

    handleMovePointerDown,
    handleAimPointerDown,
    handlePointerMove,
    handlePointerUp: finishPointer,
    handlePointerCancel: finishPointer,

    resetControls,

    triggerStun: onStun,
    triggerCharge: onCharge,
  }
}