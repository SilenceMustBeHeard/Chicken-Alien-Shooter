
"use client"

import { useEffect, useRef, type RefObject } from "react"

export type GameLoopFn = (currentTime: number) => void

export type UseGameLoopOptions = {
  canvasRef: RefObject<HTMLCanvasElement | null>
  gameStateRef: RefObject<string>
  animationIdRef: RefObject<number | null>
  update: (canvas: HTMLCanvasElement, deltaTime: number) => void
  draw: (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void
}

export function useGameLoop(options: UseGameLoopOptions) {
  const {
    canvasRef,
    gameStateRef,
    animationIdRef,
    update,
    draw,
  } = options

  const updateRef = useRef(update)
  const drawRef = useRef(draw)
  const lastTimeRef = useRef(0)

  const gameLoopRef = useRef<GameLoopFn | null>(null)

  // Keep the latest game functions available to the running loop.
  useEffect(() => {
    updateRef.current = update
    drawRef.current = draw
  }, [update, draw])

  // Create the animation loop.
  useEffect(() => {
    const gameLoop: GameLoopFn = (currentTime: number) => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext("2d")

      if (!canvas || !ctx) return

      if (gameStateRef.current === "playing") {
        const rawDeltaTime =
          currentTime - lastTimeRef.current || 16

        const deltaTime = Math.min(
          Math.max(rawDeltaTime, 1),
          34,
        )

        updateRef.current(canvas, deltaTime)
        drawRef.current(ctx, canvas)

        lastTimeRef.current = currentTime
      }

      animationIdRef.current = requestAnimationFrame(gameLoop)
    }

    gameLoopRef.current = gameLoop

    return () => {
      gameLoopRef.current = null

      if (animationIdRef.current !== null) {
        cancelAnimationFrame(animationIdRef.current)
        animationIdRef.current = null
      }
    }
  }, [canvasRef, gameStateRef, animationIdRef])

  return {
    gameLoopRef,
  }
}
