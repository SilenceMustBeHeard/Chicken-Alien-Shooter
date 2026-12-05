"use client"

import { useEffect, useRef, useState, type RefObject } from "react"
import type { Player } from "@/lib/game/types"

export type MobileControlRole = "joystick" | "shoot"

export type UseMobileControlsOptions = {
  playerRef: RefObject<Player | null>
  onStun: () => void
  onCharge: () => void
}

export function useMobileControls(options: UseMobileControlsOptions) {
  const { playerRef, onStun, onCharge } = options

  const [isMobile, setIsMobile] = useState(false)
  const [orientationWarning, setOrientationWarning] = useState(false)

  // Joystick state 
  const [joystickActive, setJoystickActive] = useState(false)
  const [joystickPos, setJoystickPos] = useState({ x: 0, y: 0 })

  // Shoot state
  const [shootButtonPressed, setShootButtonPressed] = useState(false)
  const [aimAngle, setAimAngle] = useState(0)
  const [aimActive, setAimActive] = useState(false)

  // Multitouch tracking
  const activeTouchesRef = useRef<Map<number, MobileControlRole>>(new Map())
  const joystickOriginRef = useRef<{ x: number; y: number } | null>(null)

  // Detect mobile
  useEffect(() => {
    setIsMobile("ontouchstart" in window || navigator.maxTouchPoints > 0)
  }, [])

  // Orientation warning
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

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    const canvas = e.currentTarget
    const rect = canvas.getBoundingClientRect()
    const midX = rect.left + rect.width / 2

    for (const touch of Array.from(e.changedTouches)) {
      if (touch.clientX < midX) {
        // left half — joystick
        activeTouchesRef.current.set(touch.identifier, "joystick")
        setJoystickActive(true)
        joystickOriginRef.current = { x: touch.clientX, y: touch.clientY }
        setJoystickPos({ x: 0, y: 0 })
      } else {
        // Right half — shoot / aim
        activeTouchesRef.current.set(touch.identifier, "shoot")
        setShootButtonPressed(true)
        setAimActive(true)

        const player = playerRef.current
        if (player) {
          const touchX = (touch.clientX - rect.left) * (canvas.width / rect.width)
          const touchY = (touch.clientY - rect.top) * (canvas.height / rect.height)
          const angle = Math.atan2(touchY - player.y, touchX - player.x)
          setAimAngle(angle)
        }
      }
    }
  }

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget
    const rect = canvas.getBoundingClientRect()

    for (const touch of Array.from(e.changedTouches)) {
      const role = activeTouchesRef.current.get(touch.identifier)

      if (role === "joystick") {
        const origin = joystickOriginRef.current
        if (!origin) continue

        const dx = touch.clientX - origin.x
        const dy = touch.clientY - origin.y
        const distance = Math.sqrt(dx * dx + dy * dy)
        const maxDistance = 60

        if (distance > 0.5) {
          const normalized = Math.min(distance, maxDistance) / maxDistance
          setJoystickPos({
            x: (dx / distance) * normalized,
            y: (dy / distance) * normalized,
          })
        } else {
          setJoystickPos({ x: 0, y: 0 })
        }
      } else if (role === "shoot") {
        const player = playerRef.current
        if (!player) continue

        const touchX = (touch.clientX - rect.left) * (canvas.width / rect.width)
        const touchY = (touch.clientY - rect.top) * (canvas.height / rect.height)
        const angle = Math.atan2(touchY - player.y, touchX - player.x)
        setAimAngle(angle)
      }
    }
  }

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    for (const touch of Array.from(e.changedTouches)) {
      const role = activeTouchesRef.current.get(touch.identifier)

      if (role === "joystick") {
        setJoystickActive(false)
        setJoystickPos({ x: 0, y: 0 })
        joystickOriginRef.current = null
      } else if (role === "shoot") {
        setShootButtonPressed(false)
        setAimActive(false)
      }

      activeTouchesRef.current.delete(touch.identifier)
    }
  }

  return {
    isMobile,
    orientationWarning,
    joystickActive,
    joystickPos,
    shootButtonPressed,
    aimAngle,
    aimActive,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    triggerStun: onStun,
    triggerCharge: onCharge,
  }
}