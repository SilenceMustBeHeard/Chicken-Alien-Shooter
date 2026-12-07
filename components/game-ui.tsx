
"use client"

import type React from "react"
import { Button } from "@/components/ui/button"
import { Volume2, VolumeX } from "lucide-react"
import type { GameState } from "@/lib/game/types"

type PointerPosition = {
  x: number
  y: number
}

export type GameUIProps = {
  gameState: GameState
  finalScore: number
  finalKillCount: number
  finalWave: number
  soundEnabled: boolean
  isMobile: boolean

  joystickActive: boolean
  joystickPos: { x: number; y: number }
  joystickOrigin: PointerPosition | null

  shootButtonPressed: boolean
  aimActive: boolean
  aimJoystickPos: { x: number; y: number }

  onStartGame: () => void
  onRestartGame: () => void
  onToggleSound: () => void
  onInitAudio: () => void

  onStun: () => void
  onCharge: () => void

  canvasRef: React.RefObject<HTMLCanvasElement | null>

  onMouseMove: (e: React.MouseEvent<HTMLCanvasElement>) => void
  onMouseDown: () => void
  onMouseUp: () => void

  onMovePointerDown: (e: React.PointerEvent<HTMLDivElement>) => void
  onAimPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void
  onMobilePointerMove: (e: React.PointerEvent<HTMLDivElement>) => void
  onMobilePointerUp: (e: React.PointerEvent<HTMLDivElement>) => void
  onMobilePointerCancel: (e: React.PointerEvent<HTMLDivElement>) => void
}

export function GameUI(props: GameUIProps) {
  const {
    gameState,
    finalScore,
    finalKillCount,
    finalWave,
    soundEnabled,
    isMobile,

    joystickActive,
    joystickPos,
    joystickOrigin,

    shootButtonPressed,
    aimActive,
    aimJoystickPos,

    onStartGame,
    onRestartGame,
    onToggleSound,
    onInitAudio,
    onStun,
    onCharge,

    canvasRef,
    onMouseMove,
    onMouseDown,
    onMouseUp,

    onMovePointerDown,
    onAimPointerDown,
    onMobilePointerMove,
    onMobilePointerUp,
    onMobilePointerCancel,
  } = props

  const handleAbility = (
    e: React.PointerEvent<HTMLButtonElement>,
    action: () => void
  ) => {
    e.preventDefault()
    e.stopPropagation()

    if (!e.isPrimary && e.pointerType === "mouse") return

    action()
  }

  return (
    <div className="relative flex h-[100dvh] w-full select-none items-center justify-center overflow-hidden bg-gradient-to-b from-slate-900 to-slate-950 touch-none">

      {/* Game Canvas */}
      <canvas
        ref={canvasRef}
        className="border-2 border-slate-700 rounded-lg shadow-2xl"
        style={{
          touchAction: "none",
        }}
        onMouseMove={onMouseMove}
        onMouseDown={onMouseDown}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
      />

      {/* Mobile Input Layer */}
      {isMobile && gameState === "playing" && (
        <div
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
          style={{
            touchAction: "none",
            userSelect: "none",
            WebkitUserSelect: "none",
          }}
        >
          {/* Left movement zone */}
          <div
            className="pointer-events-auto absolute inset-y-0 left-0 w-1/2"
            style={{ touchAction: "none" }}
            onPointerDown={onMovePointerDown}
            onPointerMove={onMobilePointerMove}
            onPointerUp={onMobilePointerUp}
            onPointerCancel={onMobilePointerCancel}
            onLostPointerCapture={onMobilePointerCancel}
          >
            {joystickOrigin && (
              <div
                className="pointer-events-none absolute h-32 w-32 rounded-full border-2 border-cyan-300/30 bg-cyan-500/10 backdrop-blur-md"
                style={{
                  left: joystickOrigin.x,
                  top: joystickOrigin.y,
                  transform: "translate(-50%, -50%)",
                  opacity: joystickActive ? 0.85 : 0,
                }}
              >
                <div
                  className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full border-2 border-cyan-200/70 bg-cyan-400/40 shadow-[0_0_20px_rgba(34,211,238,0.35)]"
                  style={{
                    transform: `translate(calc(-50% + ${joystickPos.x * 42}px), calc(-50% + ${joystickPos.y * 42}px))`,
                  }}
                />
              </div>
            )}

            {!joystickActive && (
              <div className="pointer-events-none absolute bottom-8 left-8 text-xs font-bold tracking-widest text-cyan-100/25">
                MOVE
              </div>
            )}
          </div>

          {/* Fixed bottom-right aim joystick */}
          <div
            className="pointer-events-auto absolute flex h-36 w-36 items-center justify-center rounded-full"
            style={{
              right: "calc(1.5rem + env(safe-area-inset-right))",
              bottom: "calc(1.5rem + env(safe-area-inset-bottom))",
              touchAction: "none",
            }}
            onPointerDown={onAimPointerDown}
            onPointerMove={onMobilePointerMove}
            onPointerUp={onMobilePointerUp}
            onPointerCancel={onMobilePointerCancel}
            onLostPointerCapture={onMobilePointerCancel}
          >
            <div
              className={`absolute inset-2 rounded-full border-2 backdrop-blur-md transition-colors ${
                aimActive
                  ? "border-red-300/70 bg-red-500/20"
                  : "border-red-300/30 bg-red-500/10"
              }`}
            />

            <div
              className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full border-2 border-red-200/80 bg-red-400/50 shadow-[0_0_20px_rgba(248,113,113,0.35)]"
              style={{
                transform: `translate(calc(-50% + ${aimJoystickPos.x * 46}px), calc(-50% + ${aimJoystickPos.y * 46}px))`,
              }}
            />

            <span className="absolute -bottom-5 text-[10px] font-black tracking-widest text-red-200/70">
              {shootButtonPressed ? "FIRING" : "AIM / FIRE"}
            </span>
          </div>
        </div>
      )}

      {/* Start Menu */}
      {gameState === "menu" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="space-y-6 px-4 text-center">
            <h1 className="animate-pulse text-5xl font-bold text-yellow-400 drop-shadow-lg sm:text-6xl">
              Chicken vs Aliens
            </h1>

            <p className="mx-auto max-w-md text-lg text-gray-300 sm:text-xl">
              Survive as long as possible against the alien invasion!
            </p>

            <div className="space-y-2 text-sm text-gray-400">
              <p>WASD or Arrow Keys to move</p>
              <p>Mouse to aim and shoot</p>
              <p>SPACE for Caca-Doo stun</p>
              <p>Q for Charge</p>
              <p className="pt-2 text-cyan-300">
                Mobile: Left joystick to move · Bottom-right joystick to aim and fire
              </p>
            </div>

            <button
              onClick={onStartGame}
              className="rounded-lg bg-yellow-500 px-8 py-4 text-xl font-bold text-black shadow-lg transition-all duration-200 hover:scale-105 hover:bg-yellow-400 active:scale-95"
            >
              Play
            </button>
          </div>
        </div>
      )}

      {/* Game Over */}
      {gameState === "gameOver" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="space-y-6 px-4 text-center">
            <h2 className="text-5xl font-bold text-red-500 drop-shadow-lg">
              Game Over
            </h2>

            <div className="space-y-3 text-white">
              <p className="text-3xl font-bold text-yellow-400">
                Survival Time:{" "}
                {Math.floor(finalScore / 60 / 60)
                  .toString()
                  .padStart(2, "0")}
                :
                {(Math.floor(finalScore / 60) % 60)
                  .toString()
                  .padStart(2, "0")}
              </p>

              <p className="text-2xl text-green-400">
                Total Kills: {finalKillCount}
              </p>

              <p className="text-xl text-gray-400">
                Waves Survived: {finalWave}
              </p>
            </div>

            <button
              onClick={onRestartGame}
              className="rounded-lg bg-green-500 px-8 py-4 text-xl font-bold text-black shadow-lg transition-all duration-200 hover:scale-105 hover:bg-green-400 active:scale-95"
            >
              Restart
            </button>
          </div>
        </div>
      )}

      {/* STUN and CHARGE */}
      {isMobile && gameState === "playing" && (
        <div
          className="absolute right-4 top-4 z-20 flex gap-3 sm:right-6 sm:top-6"
          style={{
            paddingTop: "env(safe-area-inset-top)",
            paddingRight: "env(safe-area-inset-right)",
          }}
        >
          <button
            type="button"
            aria-label="Activate stun"
            onPointerDown={(e) => handleAbility(e, onStun)}
            className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-yellow-300/50 bg-yellow-500/25 text-2xl text-yellow-200 shadow-lg backdrop-blur-md transition active:scale-90 active:bg-yellow-500/60"
          >
            💥
            <span className="text-[9px] font-black tracking-wider">
              STUN
            </span>
          </button>

          <button
            type="button"
            aria-label="Activate charge"
            onPointerDown={(e) => handleAbility(e, onCharge)}
            className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-orange-300/50 bg-orange-500/25 text-2xl text-orange-200 shadow-lg backdrop-blur-md transition active:scale-90 active:bg-orange-500/60"
          >
            ⚡
            <span className="text-[9px] font-black tracking-wider">
              CHARGE
            </span>
          </button>
        </div>
      )}

      {/* Sound Toggle */}
      <Button
        onClick={() => {
          onInitAudio()
          onToggleSound()
        }}
        size="icon"
        variant="secondary"
        className={`absolute left-3 top-3 z-30 bg-purple-900/80 hover:bg-purple-800 ${
          isMobile ? "h-11 w-11" : ""
        }`}
      >
        {soundEnabled ? <Volume2 /> : <VolumeX />}
      </Button>
    </div>
  )
}
