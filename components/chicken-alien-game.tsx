"use client"

import type React from "react"
import { useKeyboard } from "@/hooks/use-keyboard"
import { useCanvas } from "@/hooks/use-canvas"
import { useAudio } from "@/hooks/use-audio"
import { usePlayer } from "@/hooks/use-player"
import { useEnemies } from "@/hooks/use-enemies"
import { useBoss } from "@/hooks/use-boss"
import { useProjectiles } from "@/hooks/use-projectiles"
import { usePowerUps } from "@/hooks/use-powerups"
import { useGameLoop } from "@/hooks/use-game-loop"
import { useMobileControls } from "@/hooks/use-mobile-controls"
import { GameUI } from "@/components/game-ui"
import { useEffect, useMemo, useRef, useState } from "react"
import { createProjectileSpawner } from "@/lib/game/context/impl/create-projectile-spawner"
import { createEnemySpawner } from "@/lib/game/context/impl/create-enemy-spawner"
import { createParticleSpawner } from "@/lib/game/context/impl/create-particle-spawner"
import { createFloatingTextSpawner } from "@/lib/game/context/impl/create-floating-text-spawner"
import { createScreenShake } from "@/lib/game/context/impl/create-screen-shake"
import { createUIController } from "@/lib/game/context/impl/create-ui-controller"
import { getBossBehavior } from "@/lib/game/bosses"
import { drawPlayer as drawPlayerFromModule } from "@/lib/game/player"
import { drawAlienCreature as drawAlienCreatureFromModule } from "@/lib/game/enemies"
import { shoot as shootFromModule, drawProjectile as drawProjectileFromModule } from "@/lib/game/projectiles"
import { drawPowerUpDetailed as drawPowerUpDetailedFromModule } from "@/lib/game/powerups"
import { drawHud as drawHudFromModule, drawBossBar as drawBossBarFromModule } from "@/lib/game/ui"
import {
  drawBackground as drawBackgroundFromModule,
  drawParticles as drawParticlesFromModule,
  drawFloatingTexts as drawFloatingTextsFromModule,
} from "@/lib/game/background"

import type {
  Enemy,
  EnemyType,
  FlyingSaucer,
  Projectile,
  Particle,
  FloatingText,
  GameState,
  Player,
} from "@/lib/game/types"
import { DIFFICULTY_SCALING, ALIEN_COLORS } from "@/lib/game/constants"

export function ChickenAlienGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [gameState, setGameState] = useState<GameState>("menu")
  const [_score, setScore] = useState(0)
  const [finalScore, setFinalScore] = useState(0)
  const [_killCount, setKillCount] = useState(0)
  const [finalKillCount, setFinalKillCount] = useState(0)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [finalWave, setFinalWave] = useState(0)

  // Game refs
  const playerRef = useRef<Player | null>(null)
  const gameStateRef = useRef<GameState>("menu")
  const keysRef = useRef<Set<string>>(new Set())
  const mouseRef = useRef({ x: 0, y: 0, down: false })
  const flyingSaucersRef = useRef<FlyingSaucer[]>([])
  const projectilesRef = useRef<Projectile[]>([])
  const particlesRef = useRef<Particle[]>([])
  const floatingTextsRef = useRef<FloatingText[]>([])
  const killCountRef = useRef(0)
  const scoreRef = useRef(0)
  const waveRef = useRef(1)
  const spawnTimerRef = useRef(0)
  const powerUpTimerRef = useRef(0)
  const saucerSpawnTimerRef = useRef(0)
  const lastBossWaveRef = useRef(0)
  const screenShakeRef = useRef(0)
  const screenShakeXRef = useRef(0)
  const screenShakeYRef = useRef(0)
  const gameTimeRef = useRef(0)
  const animationIdRef = useRef<number | null>(null)

  // Pending actions (stun / charge)
  const pendingStunRef = useRef(false)
  const pendingChargeRef = useRef(false)

  const getAlienColor = (type: EnemyType): string => {
    return ALIEN_COLORS[type] ?? "#00ff00"
  }

  // Helpers
  const createParticles = (x: number, y: number, color: string) => {
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12
      const speed = 2 + Math.random() * 3
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 30,
        color,
      })
    }
  }

  const addScreenShake = (intensity: number) => {
    screenShakeRef.current = Math.max(screenShakeRef.current, intensity)
  }

  const addFloatingText = (x: number, y: number, text: string, color: string, size = 20) => {
    floatingTextsRef.current.push({
      x,
      y,
      text,
      color,
      life: 60,
      fontSize: size,
      velocity: { x: 0, y: -1 },
    })
  }

  // Audio hook
  const {
    audioContextRef,
    audioSystem,
    initAudio,
    playSound,
    eggSplashSound,
    enemyDeadSound,
    chickenHitSound,
    chickenDeathSound,
    powerUpSound,
    chargeSound,
    stunSound,
  } = useAudio(soundEnabled)

  // Mobile controls (приема playerRef)
  const mobileControls = useMobileControls({
    playerRef,
    onStun: () => {
      pendingStunRef.current = true
    },
    onCharge: () => {
      pendingChargeRef.current = true
    },
  })

  // Shoot
  const shoot = (canvas: HTMLCanvasElement, angle?: number) => {
    const player = playerRef.current
    if (!player) return

    shootFromModule({
      player,
      angle,
      mouseX: mouseRef.current.x,
      mouseY: mouseRef.current.y,
      pushProjectile: (proj) => projectilesRef.current.push(proj),
      playSound,
    })
  }

  // Enemies hook
  const {
    enemiesRef,
    spawnEnemies,
    updateEnemies,
  } = useEnemies({
    canvasRef,
    playerRef,
    createParticles,
    onEnemyContact: (enemy: Enemy, damage: number) => {
      const player = playerRef.current
      if (!player) return
      if (player.invincibleTime <= 0 && !player.shield) {
        player.health -= damage
        player.invincibleTime = 60
        chickenHitSound()
        addScreenShake(8)
        addFloatingText(player.x, player.y - 30, `-${damage}`, "#ff0000", 18)
        if (player.health <= 0) {
          chickenDeathSound()
          gameStateRef.current = "gameOver"
          setGameState("gameOver")
          setFinalScore(scoreRef.current)
          setFinalKillCount(killCountRef.current)
          setFinalWave(waveRef.current)
        }
      }
    },
  })

  // Player hook
  const { initPlayer, updatePlayer } = usePlayer({
    canvasRef,
    keysRef,
    mouseRef,
    playerRef,
    isMobile: mobileControls.isMobile,
    joystickActive: mobileControls.joystickActive,
    joystickPos: mobileControls.joystickPos,
    shootButtonPressed: mobileControls.shootButtonPressed,
    aimAngle: mobileControls.aimAngle,
    aimActive: mobileControls.aimActive,
    shoot,
    onCharge: () => {
      chargeSound()
      const player = playerRef.current
      if (player) {
        addFloatingText(player.x, player.y - 40, "CHARGE!", "#ff0000", 24)
        addScreenShake(10)
      }
    },
    onStun: () => {
      stunSound()
      const player = playerRef.current
      if (player) {
        player.stunCooldown = 10000
        addFloatingText(player.x, player.y - 40, "CACA-DOO!", "#ffff00", 24)
        addScreenShake(8)
        enemiesRef.current.forEach((enemy) => {
          enemy.stunned = true
          enemy.stunnedTime = 3000
        })
      }
    },
    chickenHitSound,
  })

  // Power-ups hook
  const {
    powerUpsRef,
    spawnPowerUp,
    spawnWeaponPowerUp,
    updatePowerUps,
  } = usePowerUps({
    playerRef,
    onCollect: (powerUp, player) => {
      powerUpSound()
      switch (powerUp.type) {
        case "doubleYolk":
        case "scrambled":
        case "hardBoiled":
        case "explosive":
        case "golden":
          player.weaponType = powerUp.type
          player.weaponTime = 15000
          addFloatingText(player.x, player.y - 40, powerUp.type.toUpperCase(), "#ffaa00", 20)
          break
        case "shield":
          player.shield = true
          player.shieldTime = 10000
          addFloatingText(player.x, player.y - 40, "SHIELD!", "#00ffff", 20)
          break
        case "health":
          player.health = Math.min(player.health + 30, player.maxHealth)
          addFloatingText(player.x, player.y - 40, "+30 HP", "#00ff00", 20)
          break
        case "speedBoost":
          player.speed = 8
          setTimeout(() => {
            if (playerRef.current) playerRef.current.speed = 5
          }, 5000)
          addFloatingText(player.x, player.y - 40, "SPEED UP!", "#ff00ff", 20)
          break
        case "charge":
          player.chargeCooldown = 0
          addFloatingText(player.x, player.y - 40, "CHARGE READY!", "#ff4400", 22)
          break
      }
    },
  })

  // Canvas hook
  useCanvas(canvasRef, playerRef)

  // Keyboard hook
  useKeyboard(keysRef, gameStateRef, playerRef, mouseRef, () => {
    chargeSound()
    const player = playerRef.current
    if (player) {
      addFloatingText(player.x, player.y - 40, "CHARGE!", "#ff0000", 24)
      addScreenShake(10)
    }
  })

  // Flying saucer spawn
  const spawnFlyingSaucer = (canvas: HTMLCanvasElement) => {
    const side = Math.random() < 0.5 ? 0 : 1
    const y = Math.random() * (canvas.height * 0.6) + canvas.height * 0.1
    flyingSaucersRef.current.push({
      x: side === 0 ? -30 : canvas.width + 30,
      y,
      radius: 18,
      speed: 1.5 + Math.random(),
      health: 5,
      direction: side === 0 ? 1 : -1,
      bobOffset: Math.random() * Math.PI * 2,
    })
  }

  // gameContext
  const gameContext = useMemo(() => {
    const projectiles = createProjectileSpawner(projectilesRef)
    const enemies = createEnemySpawner(
      enemiesRef,
      canvasRef.current?.width ?? 800,
      canvasRef.current?.height ?? 600,
      getAlienColor,
    )
    const particles = createParticleSpawner(particlesRef)
    const floatingTexts = createFloatingTextSpawner(floatingTextsRef)
    const screenShake = createScreenShake(screenShakeRef)
    const ui = createUIController({
      setGameState,
      setScore,
      setKillCount,
      setFinalScore,
      setFinalKillCount,
      setFinalWave,
      gameStateRef,
    })

    return {
      projectiles,
      enemies,
      particles,
      floatingTexts,
      screenShake,
      audio: audioSystem,
      ui,
    }
  }, [
    projectilesRef,
    enemiesRef,
    particlesRef,
    floatingTextsRef,
    screenShakeRef,
    audioContextRef,
    gameStateRef,
    canvasRef,
    audioSystem,
  ])

  // Boss hook
  const { bossRef, spawnBoss, updateBoss } = useBoss({
    canvasRef,
    playerRef,
    enemiesRef,
    projectilesRef,
    waveRef,
    lastBossWaveRef,
    gameTimeRef,
    scoreRef,
    killCountRef,
    gameStateRef,
    gameContext,
    playSound,
    chickenHitSound,
    addFloatingText,
    addScreenShake,
    spawnWeaponPowerUp,
    setScore,
    setKillCount,
    setFinalScore,
    setFinalKillCount,
    setFinalWave,
    setGameState,
  })

  // Projectiles hook
  const { updateProjectiles } = useProjectiles({
    projectilesRef,
    playerRef,
    bossRef,
    enemiesRef,
    playSound,
    onLeviathanWaveHit: (proj, player) => {
      player.health -= 50
      player.invincibleTime = 120
      chickenHitSound()
      addScreenShake(40)
      addFloatingText(player.x, player.y - 40, "-50", "#ff0000", 32)

      const waveDx = proj.x - player.x
      const waveDy = proj.y - player.y
      const pushAngle = Math.atan2(waveDy, waveDx)
      const canvas = canvasRef.current
      if (!canvas) return
      const mapDiagonal = Math.sqrt(canvas.width ** 2 + canvas.height ** 2)
      const kickDistance = mapDiagonal * 1.2

      player.x += Math.cos(pushAngle) * kickDistance
      player.y += Math.sin(pushAngle) * kickDistance
      player.x = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x))
      player.y = Math.max(player.radius, Math.min(canvas.height - player.radius, player.y))

      createParticles(player.x, player.y, "#a855f7")
      playSound(150, 0.4, "sawtooth")
      playSound(80, 0.6, "triangle")

      if (player.health <= 0) {
        chickenDeathSound()
        gameStateRef.current = "gameOver"
        setGameState("gameOver")
        setFinalScore(scoreRef.current)
        setFinalKillCount(killCountRef.current)
        setFinalWave(waveRef.current)
      }
    },
    onEnemyProjectileHitPlayer: (proj, player) => {
      player.health -= proj.damage
      player.invincibleTime = 30
      chickenHitSound()
      addScreenShake(6)
      addFloatingText(player.x, player.y - 30, `-${proj.damage}`, "#ff4444", 18)
      createParticles(proj.x, proj.y, proj.color || "#28f0ff")

      if (player.health <= 0) {
        chickenDeathSound()
        gameStateRef.current = "gameOver"
        setGameState("gameOver")
        setFinalScore(scoreRef.current)
        setFinalKillCount(killCountRef.current)
        setFinalWave(waveRef.current)
      }
    },
    onBossHit: (proj, boss) => {
      if (boss.isArmored && boss.armor !== undefined && boss.armor > 0) {
        boss.armor -= proj.damage
        createParticles(proj.x, proj.y, "#94a3b8")
        if (boss.armor <= 0) {
          boss.armor = 0
          boss.isArmored = false
          addFloatingText(boss.x, boss.y - 50, "ARMOR BROKEN!", "#fbbf24", 28)
          addScreenShake(20)
          playSound(150, 0.5, "sawtooth")
        }
      } else {
        boss.health -= proj.damage
      }

      eggSplashSound()
      createParticles(boss.x, boss.y, "#ff4444")
      addFloatingText(boss.x, boss.y - 30, `-${proj.damage}`, "#ff9999", 18)
      addScreenShake(4)

      if (proj.explosive) {
        createParticles(proj.x, proj.y, proj.color ?? "#ffffff")
        playSound(150, 0.2, "sawtooth")
        addFloatingText(proj.x, proj.y - 20, "BOOM!", "#ff6600", 20)
      }

      if (boss.health <= 0) {
        enemyDeadSound()
        scoreRef.current += 500
        setScore(scoreRef.current)
        killCountRef.current += 1
        setKillCount(killCountRef.current)
        createParticles(boss.x, boss.y, "#ff0000")
        addFloatingText(boss.x, boss.y - 40, "+500", "#ffff00", 28)
        addScreenShake(15)
        for (let p = 0; p < 3; p++) {
          spawnWeaponPowerUp(boss.x + (Math.random() - 0.5) * 80, boss.y + (Math.random() - 0.5) * 80)
        }
        bossRef.current = null
        lastBossWaveRef.current = waveRef.current
      }
    },
    onEnemyHit: (proj, enemy) => {
      const damage = proj.damage
      enemy.health -= damage
      enemy.hitFlash = 5

      eggSplashSound()
      createParticles(proj.x, proj.y, proj.color ?? "#ffffff")
      addFloatingText(enemy.x, enemy.y - 20, `-${damage}`, "#ff9999", 16)

      if (!proj.piercing) {
        proj.dead = true
      }

      if (enemy.health <= 0) {
        enemyDeadSound()
        scoreRef.current += 10
        setScore(scoreRef.current)
        killCountRef.current += 1
        setKillCount(killCountRef.current)
        createParticles(enemy.x, enemy.y, enemy.color || "#ff00ff")
        addFloatingText(enemy.x, enemy.y - 30, "+10", "#ffff00", 20)
        addScreenShake(3)

        if (enemy.type === "splitter" && enemy.radius > 8) {
          for (let j = 0; j < 2; j++) {
            const angle = (Math.PI / 3) * j + (Math.random() * Math.PI) / 6
            enemiesRef.current.push({
              x: enemy.x + Math.cos(angle) * 20,
              y: enemy.y + Math.sin(angle) * 20,
              radius: 8,
              speed: enemy.speed * 1.2,
              health: 1,
              maxHealth: 1,
              groupId: enemy.groupId,
              type: "grunt",
              alienType: "grunt",
              color: getAlienColor("grunt"),
            })
          }
        }

        const index = enemiesRef.current.indexOf(enemy)
        if (index > -1) {
          enemiesRef.current.splice(index, 1)
        }
      }
    },
    createParticles,
    addFloatingText,
    addScreenShake,
    eggSplashSound,
    enemyDeadSound,
    chickenHitSound,
    chickenDeathSound,
    setGameOver: () => {
      gameStateRef.current = "gameOver"
      setGameState("gameOver")
    },
    spawnWeaponPowerUp,
    getAlienColor,
    scoreRef,
    setScore,
    killCountRef,
    setKillCount,
  })

  // initGameState
  const initGameState = () => {
    enemiesRef.current = []
    flyingSaucersRef.current = []
    projectilesRef.current = []
    powerUpsRef.current = []
    particlesRef.current = []
    floatingTextsRef.current = []
    bossRef.current = null
    scoreRef.current = 0
    waveRef.current = 1
    spawnTimerRef.current = 0
    powerUpTimerRef.current = 0
    saucerSpawnTimerRef.current = 0
    lastBossWaveRef.current = 0
    screenShakeRef.current = 0
    setScore(0)
  }

  // Fullscreen + orientation lock
  const enterMobileFullscreen = () => {
    if (!mobileControls.isMobile) return
    try {
      document.documentElement.requestFullscreen?.().catch(() => {})
    } catch {
      // ignore
    }
    try {
      const screenOrientation = screen.orientation as unknown as {
        lock?: (orientation: string) => Promise<void>
      }
      screenOrientation.lock?.("landscape").catch(() => {})
    } catch {
      // ignore
    }
  }

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    
    mobileControls.handleTouchMove(e)
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    mouseRef.current.x = (e.clientX - rect.left) * scaleX
    mouseRef.current.y = (e.clientY - rect.top) * scaleY
  }

  const handleMouseDown = () => {
    mouseRef.current.down = true
  }

  const handleMouseUp = () => {
    mouseRef.current.down = false
  }

  // Update
  const update = (canvas: HTMLCanvasElement, deltaTime: number) => {
    const player = playerRef.current
    if (!player) return

    const frameScale = Math.min(Math.max(deltaTime, 0) / (1000 / 60), 1.5)
    gameTimeRef.current += Math.min(deltaTime, 100)

    const timeInSeconds = gameTimeRef.current / 1000
    const difficultyTier = Math.floor(timeInSeconds / 30)
    const currentSpawnInterval = Math.max(
      4000 - difficultyTier * DIFFICULTY_SCALING.SPAWN_FREQUENCY_DECREASE_PER_30S,
      DIFFICULTY_SCALING.MIN_SPAWN_INTERVAL,
    )

    if (screenShakeRef.current > 0) {
      screenShakeRef.current -= 1
      screenShakeXRef.current = (Math.random() - 0.5) * screenShakeRef.current
      screenShakeYRef.current = (Math.random() - 0.5) * screenShakeRef.current
    } else {
      screenShakeXRef.current = 0
      screenShakeYRef.current = 0
    }

    // Pending stun 
    if (pendingStunRef.current) {
      pendingStunRef.current = false
      stunSound()
      if (player.stunCooldown <= 0 && !player.isCharging) {
        player.stunCooldown = 10000
        addFloatingText(player.x, player.y - 40, "CACA-DOO!", "#ffff00", 24)
        addScreenShake(8)
        enemiesRef.current.forEach((enemy) => {
          enemy.stunned = true
          enemy.stunnedTime = 3000
        })
      }
    }

    // Pending charge 
    if (pendingChargeRef.current) {
      pendingChargeRef.current = false
      chargeSound()
      if (!player.isCharging && player.chargeCooldown <= 0) {
        let dirX = 0
        let dirY = 0
        if (mobileControls.joystickActive && (mobileControls.joystickPos.x !== 0 || mobileControls.joystickPos.y !== 0)) {
          dirX = mobileControls.joystickPos.x
          dirY = mobileControls.joystickPos.y
        } else {
          const angle = mobileControls.aimActive ? mobileControls.aimAngle : 0
          dirX = Math.cos(angle)
          dirY = Math.sin(angle)
        }
        const len = Math.sqrt(dirX * dirX + dirY * dirY) || 1
        player.isCharging = true
        player.chargeDistance = 0
        player.chargeCooldown = 15000
        player.chargeDirection = { x: dirX / len, y: dirY / len }
        player.chargeReady = false

        addFloatingText(player.x, player.y - 40, "CHARGE!", "#ff0000", 24)
        addScreenShake(10)
      }
    }

    updatePlayer(canvas, deltaTime)

    // Spawn boss
    if (waveRef.current - lastBossWaveRef.current >= 5 && !bossRef.current) {
      spawnBoss(canvas)
      lastBossWaveRef.current = waveRef.current
    }

    // Spawn enemies
    if (!bossRef.current) {
      spawnTimerRef.current += deltaTime
      if (spawnTimerRef.current > currentSpawnInterval) {
        spawnEnemies(waveRef.current, timeInSeconds)
        spawnTimerRef.current = 0
        waveRef.current++
      }
    }

    const powerUpInterval =
      timeInSeconds < DIFFICULTY_SCALING.POWER_UP_TRANSITION_TIME
        ? DIFFICULTY_SCALING.POWER_UP_EARLY_INTERVAL
        : DIFFICULTY_SCALING.POWER_UP_LATE_INTERVAL

    powerUpTimerRef.current += deltaTime
    if (powerUpTimerRef.current > powerUpInterval && powerUpsRef.current.length < 3) {
      spawnPowerUp(canvas)
      powerUpTimerRef.current = 0
    }

    // Spawn saucers
    saucerSpawnTimerRef.current += deltaTime
    if (saucerSpawnTimerRef.current > 12000 && flyingSaucersRef.current.length < 2) {
      spawnFlyingSaucer(canvas)
      saucerSpawnTimerRef.current = 0
    }

    updateBoss(canvas, deltaTime)
    updateEnemies(canvas, deltaTime, frameScale)

    flyingSaucersRef.current = flyingSaucersRef.current.filter((saucer) => {
      saucer.x += saucer.speed * saucer.direction
      saucer.bobOffset += 0.05
      saucer.y += Math.sin(saucer.bobOffset) * 0.5

      for (let i = 0; i < projectilesRef.current.length; i++) {
        const proj = projectilesRef.current[i]
        const dx = proj.x - saucer.x
        const dy = proj.y - saucer.y
        const dist = Math.sqrt(dx * dx + dy * dy)

        if (dist < proj.radius + saucer.radius) {
          saucer.health -= proj.damage
          eggSplashSound()

          if (!proj.piercing) {
            projectilesRef.current.splice(i, 1)
            i--
          }

          if (saucer.health <= 0) {
            enemyDeadSound()
            scoreRef.current += 50
            setScore(scoreRef.current)
            createParticles(saucer.x, saucer.y, "#00ffff")
            addFloatingText(saucer.x, saucer.y - 30, "+50", "#ffff00", 24)
            addScreenShake(6)
            spawnWeaponPowerUp(saucer.x, saucer.y)
            return false
          }
        }
      }

      if (saucer.x < -50 || saucer.x > canvas.width + 50) {
        return false
      }

      return saucer.health > 0
    })

    if (player.health <= 0) {
      chickenDeathSound()
      setFinalScore(scoreRef.current)
      setFinalKillCount(killCountRef.current)
      setGameState("gameOver")
      gameStateRef.current = "gameOver"
      setFinalWave(waveRef.current)
    }

    updateProjectiles(canvas, player, deltaTime)
    updatePowerUps(player, deltaTime)

    particlesRef.current = particlesRef.current.filter((particle) => {
      particle.x += particle.vx
      particle.y += particle.vy
      particle.vy += 0.1
      particle.life--
      return particle.life > 0
    })

    floatingTextsRef.current = floatingTextsRef.current.filter((text) => {
      text.x += text.velocity.x
      text.y += text.velocity.y
      text.life--
      return text.life > 0
    })

    scoreRef.current += 1
    if (scoreRef.current % 60 === 0) {
      setScore(scoreRef.current)
    }
  }

  // Draw
  const draw = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
    ctx.save()
    ctx.translate(screenShakeXRef.current, screenShakeYRef.current)

    drawBackgroundFromModule(ctx, canvas)

    const player = playerRef.current
    if (!player) {
      ctx.restore()
      return
    }

    drawParticlesFromModule(ctx, particlesRef.current)

    const animationTime = Date.now()
    enemiesRef.current.forEach((enemy) => {
      drawAlienCreatureFromModule(ctx, enemy, animationTime)
      const bob = Math.sin(animationTime / 180 + enemy.x * 0.02) * enemy.radius * 0.08

      if (enemy.maxHealth > 3) {
        const barWidth = enemy.radius * 2
        const barHeight = 4
        const healthPercent = enemy.health / enemy.maxHealth
        ctx.fillStyle = "#35152a"
        ctx.fillRect(enemy.x - barWidth / 2, enemy.y + bob - enemy.radius - 8, barWidth, barHeight)
        ctx.fillStyle = enemy.type === "tank" ? "#fbbf24" : "#67e8f9"
        ctx.fillRect(enemy.x - barWidth / 2, enemy.y + bob - enemy.radius - 8, barWidth * healthPercent, barHeight)
      }

      if (enemy.stunned) {
        ctx.fillStyle = "#fef08a"
        ctx.font = "bold 16px Arial"
        ctx.textAlign = "center"
        ctx.fillText("Z", enemy.x - 10, enemy.y + bob - enemy.radius - 15)
        ctx.fillText("z", enemy.x - 5, enemy.y + bob - enemy.radius - 25)
        ctx.fillText("z", enemy.x, enemy.y + bob - enemy.radius - 35)
      }
    })

    flyingSaucersRef.current.forEach((saucer) => {
      ctx.fillStyle = "#00ffff"
      ctx.beginPath()
      ctx.ellipse(saucer.x, saucer.y, saucer.radius, saucer.radius * 0.5, 0, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = "#0099cc"
      ctx.beginPath()
      ctx.ellipse(saucer.x, saucer.y - 5, saucer.radius * 0.6, saucer.radius * 0.4, 0, 0, Math.PI * 2)
      ctx.fill()

      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2
        const x = saucer.x + Math.cos(angle) * saucer.radius * 0.7
        const y = saucer.y + Math.sin(angle) * saucer.radius * 0.3
        ctx.fillStyle = i % 2 === 0 ? "#ffff00" : "#ff00ff"
        ctx.beginPath()
        ctx.arc(x, y, 2, 0, Math.PI * 2)
        ctx.fill()
      }

      ctx.fillStyle = "#fff"
      ctx.font = "10px Arial"
      ctx.textAlign = "center"
      ctx.fillText(`${saucer.health}`, saucer.x, saucer.y + saucer.radius + 10)
    })

    const boss = bossRef.current
    if (boss) {
      const bossTime = Date.now()
      const bossBob = Math.sin(bossTime / 260) * 4
      const bossBreath = 1

      ctx.save()
      ctx.translate(0, bossBob)
      ctx.translate(boss.x, boss.y)
      ctx.scale(bossBreath, bossBreath)
      ctx.translate(-boss.x, -boss.y)

      ctx.fillStyle = "rgba(0, 0, 0, 0.3)"
      ctx.beginPath()
      ctx.ellipse(boss.x, boss.y + boss.radius + 10, boss.radius * 0.8, boss.radius * 0.3, 0, 0, Math.PI * 2)
      ctx.fill()

      let bossColor = "#ff0000"
      switch (boss.type) {
        case "alienMouse":
          bossColor = "#a78bfa"
          break
        case "alienBumblebee":
          bossColor = "#facc15"
          break
        case "alienOctopus":
          bossColor = "#ec4899"
          break
        case "alienMantis":
          bossColor = "#22c55e"
          break
        case "abductor":
          bossColor = "#cc0000"
          break
        case "queenXenoHen":
          bossColor = "#ff3333"
          break
        case "devourer":
          bossColor = "#990000"
          break
      }

      const pulse = 1 + Math.sin(Date.now() / 300) * 0.05
      ctx.fillStyle = bossColor
      ctx.beginPath()
      ctx.arc(boss.x, boss.y, boss.radius * pulse, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = "#ffffff"
      ctx.lineWidth = 3
      ctx.stroke()

      {
        const behavior = getBossBehavior(boss.type)
        const playerForDraw = playerRef.current
        if (playerForDraw) {
          ctx.save()
          behavior.draw(ctx, boss, bossTime, playerForDraw)
          ctx.restore()
        }
      }

      drawBossBarFromModule(ctx, canvas, boss)

      ctx.restore()
    }

    projectilesRef.current.forEach((proj) => {
      drawProjectileFromModule(ctx, proj)
    })

    drawFloatingTextsFromModule(ctx, floatingTextsRef.current)

    if (player.shield) {
      const shieldPulse = 1 + Math.sin(Date.now() / 150) * 0.1
      ctx.strokeStyle = "#00ffff"
      ctx.shadowBlur = 15
      ctx.shadowColor = "#00ffff"
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(player.x, player.y, (player.radius + 5) * shieldPulse, 0, Math.PI * 2)
      ctx.stroke()
      ctx.shadowBlur = 0
    }

    drawPlayerFromModule(ctx, player)

    enemiesRef.current.forEach((enemy) => {
      ctx.save()
      ctx.translate(enemy.x, enemy.y)

      if (enemy.stunned) {
        ctx.strokeStyle = "yellow"
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(0, -enemy.radius - 15, 8, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = "yellow"
        ctx.font = "bold 16px Arial"
        ctx.textAlign = "center"
        ctx.fillText("Z", -5, -enemy.radius - 25)
        ctx.fillText("Z", 5, -enemy.radius - 32)
        ctx.fillText("Z", 0, -enemy.radius - 38)
      }

      ctx.restore()
    })

    powerUpsRef.current.forEach((powerUp) => {
      drawPowerUpDetailedFromModule(ctx, powerUp)
    })

    drawHudFromModule(ctx, {
      player,
      canvas,
      score: scoreRef.current,
      killCount: killCountRef.current,
      wave: waveRef.current,
    })

    ctx.restore()
  }

  // Game loop
  const { gameLoopRef } = useGameLoop({
    canvasRef,
    gameStateRef,
    animationIdRef,
    update,
    draw,
  })

  const startGame = () => {
    initAudio()
    initPlayer()
    initGameState()
    gameStateRef.current = "playing"
    setGameState("playing")
    enterMobileFullscreen()
    if (animationIdRef.current === null && gameLoopRef.current) {
      animationIdRef.current = requestAnimationFrame(gameLoopRef.current)
    }
  }

  const restartGame = () => {
    startGame()
  }

  // Keyboard listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.key.toLowerCase())
    }
    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase())
    }

    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("keyup", handleKeyUp)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("keyup", handleKeyUp)
      if (animationIdRef.current) {
        cancelAnimationFrame(animationIdRef.current)
      }
    }
  }, [])

  return (
    <>
      <GameUI
        gameState={gameState}
        finalScore={finalScore}
        finalKillCount={finalKillCount}
        finalWave={finalWave}
        soundEnabled={soundEnabled}
        isMobile={mobileControls.isMobile}
        joystickActive={mobileControls.joystickActive}
        joystickPos={mobileControls.joystickPos}
        shootButtonPressed={mobileControls.shootButtonPressed}
        aimActive={mobileControls.aimActive}
        onStartGame={startGame}
        onRestartGame={restartGame}
        onToggleSound={() => setSoundEnabled(!soundEnabled)}
        onInitAudio={initAudio}
        onStun={mobileControls.triggerStun}
        onCharge={mobileControls.triggerCharge}
        canvasRef={canvasRef}
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onTouchStart={mobileControls.handleTouchStart}
        onTouchMove={mobileControls.handleTouchMove}
        onTouchEnd={mobileControls.handleTouchEnd}
      />

      {/* Orientation warning */}
      {mobileControls.orientationWarning && mobileControls.isMobile && (
        <div className="fixed inset-0 bg-black/95 flex items-center justify-center z-50">
          <div className="text-center text-white px-6">
            <p className="text-5xl mb-6">🔄</p>
            <p className="text-2xl font-bold mb-2">Flip Your Device</p>
          </div>
        </div>
      )}
    </>
  )
}