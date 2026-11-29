"use client"

import { useEffect, useState } from "react"

export function useMobileControls() {
  const [isMobile, setIsMobile] = useState(false)
  const [joystickActive, setJoystickActive] = useState(false)
  const [joystickPos, setJoystickPos] = useState({ x: 0, y: 0 })
  const [shootButtonPressed, setShootButtonPressed] = useState(false)
  const [orientationWarning, setOrientationWarning] = useState(false)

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

  const handleJoystickStart = (e: React.TouchEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setJoystickActive(true)
  }

  const handleJoystickMove = (e: React.TouchEvent) => {
    e.preventDefault()
    e.stopPropagation()

   
    const touch = e.touches[0]
    const joystick = e.currentTarget as HTMLElement
    const rect = joystick.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2

    const dx = touch.clientX - centerX
    const dy = touch.clientY - centerY
    const distance = Math.sqrt(dx * dx + dy * dy)
    const maxDistance = rect.width / 2

    if (distance > 0) {
      const normalized = Math.min(distance, maxDistance) / maxDistance
      setJoystickPos({
        x: (dx / distance) * normalized,
        y: (dy / distance) * normalized,
      })
    }
  }

  const handleJoystickEnd = (e: React.TouchEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setJoystickActive(false)
    setJoystickPos({ x: 0, y: 0 })
  }

  const handleShootStart = (e: React.TouchEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setShootButtonPressed(true)
  }

  const handleShootEnd = (e: React.TouchEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setShootButtonPressed(false)
  }

  return {
    isMobile,
    joystickActive,
    joystickPos,
    shootButtonPressed,
    orientationWarning,
    handleJoystickStart,
    handleJoystickMove,
    handleJoystickEnd,
    handleShootStart,
    handleShootEnd,
  }
}