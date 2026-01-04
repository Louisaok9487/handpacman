
import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GameStatus } from '../types';
import { MAZE_LAYOUT, GRID_SIZE, WALL_HEIGHT, PACMAN_SPEED, GHOST_SPEED } from '../constants';

interface GameSceneProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  status: GameStatus;
  onStatusChange: (status: GameStatus) => void;
  onScoreUpdate: (score: number) => void;
  onLifeLoss: () => void;
  onDebugUpdate: (text: string) => void;
}

const GameScene: React.FC<GameSceneProps> = ({ 
  videoRef, 
  status, 
  onStatusChange, 
  onScoreUpdate, 
  onLifeLoss,
  onDebugUpdate
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef(status);
  
  // Sync ref with prop
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const stateRef = useRef({
    pacmanPos: { x: 9, z: 15 },
    ghosts: [
      { x: 9, z: 9, color: 0xff0000, dir: { x: 1, z: 0 } },
      { x: 9, z: 10, color: 0xffb8ff, dir: { x: -1, z: 0 } },
      { x: 8, z: 9, color: 0x00ffff, dir: { x: 0, z: 1 } },
      { x: 10, z: 9, color: 0xffb852, dir: { x: 0, z: -1 } },
    ],
    targetDir: { x: 0, z: 0 },
    pellets: [] as THREE.Mesh[],
    walls: [] as THREE.Mesh[],
    isMouthOpen: true,
    mouthAngle: 0,
    mouthOpening: true,
    lastFrameTime: 0,
    handDetected: false,
    handPos: { x: 0.5, y: 0.5 }
  });

  const refs = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    pacman?: THREE.Group;
    ghostMeshes: THREE.Mesh[];
    animationId?: number;
    hands?: any;
    cameraUtil?: any;
    initialized: boolean;
  }>({
    ghostMeshes: [],
    initialized: false
  });

  useEffect(() => {
    if (!containerRef.current || refs.current.initialized) return;
    refs.current.initialized = true;

    // --- THREE.JS INITIALIZATION ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.02);

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(19, 25, 30);
    camera.lookAt(19, 0, 21);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    containerRef.current.appendChild(renderer.domElement);

    refs.current.scene = scene;
    refs.current.camera = camera;
    refs.current.renderer = renderer;

    // Lights
    const ambientLight = new THREE.AmbientLight(0x404040, 2);
    scene.add(ambientLight);

    const pointLight = new THREE.PointLight(0xffffff, 50, 100);
    pointLight.position.set(19, 10, 21);
    scene.add(pointLight);

    // --- MAZE CREATION ---
    const wallGeo = new THREE.BoxGeometry(GRID_SIZE, WALL_HEIGHT, GRID_SIZE);
    const wallMat = new THREE.MeshPhongMaterial({ 
      color: 0x2121ff, 
      emissive: 0x0000aa,
      specular: 0x555555,
      shininess: 30
    });
    
    const pelletGeo = new THREE.SphereGeometry(0.2, 8, 8);
    const pelletMat = new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0xaaaaaa });

    for (let row = 0; row < MAZE_LAYOUT.length; row++) {
      for (let col = 0; col < MAZE_LAYOUT[row].length; col++) {
        const x = col * GRID_SIZE;
        const z = row * GRID_SIZE;

        if (MAZE_LAYOUT[row][col] === 1) {
          const wall = new THREE.Mesh(wallGeo, wallMat);
          wall.position.set(x, WALL_HEIGHT / 2, z);
          scene.add(wall);
          stateRef.current.walls.push(wall);
        } else if (MAZE_LAYOUT[row][col] === 0) {
          const pellet = new THREE.Mesh(pelletGeo, pelletMat);
          pellet.position.set(x, 0.5, z);
          scene.add(pellet);
          stateRef.current.pellets.push(pellet);
        }
      }
    }

    // --- PACMAN ---
    const pacmanGroup = new THREE.Group();
    const bodyGeo = new THREE.SphereGeometry(0.7, 32, 32, 0, Math.PI * 2, 0, Math.PI);
    const bodyMat = new THREE.MeshPhongMaterial({ color: 0xffff00 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.rotation.x = Math.PI / 2;
    pacmanGroup.add(body);
    scene.add(pacmanGroup);
    refs.current.pacman = pacmanGroup;

    // --- GHOSTS ---
    stateRef.current.ghosts.forEach((g) => {
      const gGeo = new THREE.CapsuleGeometry(0.6, 0.8, 4, 8);
      const gMat = new THREE.MeshPhongMaterial({ color: g.color });
      const ghost = new THREE.Mesh(gGeo, gMat);
      ghost.position.set(g.x * GRID_SIZE, 0.8, g.z * GRID_SIZE);
      scene.add(ghost);
      refs.current.ghostMeshes.push(ghost);
    });

    // --- MEDIAPIPE INITIALIZATION ---
    // Safely access the Hands constructor which can be global or in a namespace
    const HandsConstructor = (window as any).Hands || (window as any).mpHands?.Hands;
    
    if (!HandsConstructor) {
      onDebugUpdate("Critical: Hands constructor not found");
      return;
    }

    const hands = new HandsConstructor({
      locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });

    hands.onResults((results: any) => {
      if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        stateRef.current.handDetected = true;
        const indexTip = results.multiHandLandmarks[0][8];
        stateRef.current.handPos = { x: indexTip.x, y: indexTip.y };
        onDebugUpdate("Tracking: ACTIVE");
      } else {
        stateRef.current.handDetected = false;
        onDebugUpdate("Tracking: LOST (Show your hand)");
      }
    });

    if (videoRef.current) {
      // @ts-ignore
      const cameraUtil = new window.Camera(videoRef.current, {
        onFrame: async () => {
          if (refs.current.hands) {
            await refs.current.hands.send({ image: videoRef.current! });
          }
        },
        width: 640,
        height: 480
      });
      cameraUtil.start();
      refs.current.cameraUtil = cameraUtil;
    }

    refs.current.hands = hands;

    // --- GAME LOOP ---
    const loop = (time: number) => {
      const currentStatus = statusRef.current;
      
      if (currentStatus === GameStatus.LOADING) {
        onStatusChange(GameStatus.PLAYING);
      }

      stateRef.current.lastFrameTime = time;

      if (currentStatus === GameStatus.PLAYING) {
        updateGame();
      }

      renderer.render(scene, camera);
      refs.current.animationId = requestAnimationFrame(loop);
    };

    const updateGame = () => {
      if (!refs.current.pacman || !refs.current.camera) return;

      // 1. Process Hand Input for direction
      if (stateRef.current.handDetected) {
        const hX = 1.0 - stateRef.current.handPos.x;
        const hY = stateRef.current.handPos.y;
        const deadzone = 0.1;
        let dx = 0;
        let dz = 0;

        if (hX > 0.5 + deadzone) dx = 1;
        else if (hX < 0.5 - deadzone) dx = -1;
        
        if (hY > 0.5 + deadzone) dz = 1;
        else if (hY < 0.5 - deadzone) dz = -1;

        if (Math.abs(hX - 0.5) > Math.abs(hY - 0.5)) dz = 0;
        else dx = 0;

        stateRef.current.targetDir = { x: dx, z: dz };
      }

      // 2. Move Pac-Man
      const p = stateRef.current.pacmanPos;
      const tDir = stateRef.current.targetDir;

      if (tDir.x !== 0 || tDir.z !== 0) {
        const nextX = p.x + tDir.x * PACMAN_SPEED;
        const nextZ = p.z + tDir.z * PACMAN_SPEED;
        const gridX = Math.round(nextX);
        const gridZ = Math.round(nextZ);

        if (MAZE_LAYOUT[gridZ] && MAZE_LAYOUT[gridZ][gridX] === 0) {
          p.x = nextX;
          p.z = nextZ;
          refs.current.pacman.position.set(p.x * GRID_SIZE, 0.8, p.z * GRID_SIZE);
          
          if (tDir.x > 0) refs.current.pacman.rotation.y = 0;
          if (tDir.x < 0) refs.current.pacman.rotation.y = Math.PI;
          if (tDir.z > 0) refs.current.pacman.rotation.y = Math.PI / 2;
          if (tDir.z < 0) refs.current.pacman.rotation.y = -Math.PI / 2;
        }
      }

      // 3. Collect Pellets
      stateRef.current.pellets = stateRef.current.pellets.filter(pellet => {
        const dist = refs.current.pacman!.position.distanceTo(pellet.position);
        if (dist < 1.0) {
          scene.remove(pellet);
          onScoreUpdate(10);
          return false;
        }
        return true;
      });

      if (stateRef.current.pellets.length === 0) {
        onStatusChange(GameStatus.WON);
      }

      // 4. Update Ghosts
      stateRef.current.ghosts.forEach((g, i) => {
        const mesh = refs.current.ghostMeshes[i];
        if (Math.random() < 0.02) {
           const dirs = [{x:1,z:0},{x:-1,z:0},{x:0,z:1},{x:0,z:-1}];
           const validDirs = dirs.filter(d => {
             const nx = Math.round(g.x + d.x);
             const nz = Math.round(g.z + d.z);
             return MAZE_LAYOUT[nz] && MAZE_LAYOUT[nz][nx] === 0;
           });
           if (validDirs.length > 0) {
             g.dir = validDirs[Math.floor(Math.random() * validDirs.length)];
           }
        }

        const nextGX = g.x + g.dir.x * GHOST_SPEED;
        const nextGZ = g.z + g.dir.z * GHOST_SPEED;
        const gx = Math.round(nextGX);
        const gz = Math.round(nextGZ);

        if (MAZE_LAYOUT[gz] && MAZE_LAYOUT[gz][gx] === 0) {
          g.x = nextGX;
          g.z = nextGZ;
        } else {
          g.dir.x *= -1;
          g.dir.z *= -1;
        }
        mesh.position.set(g.x * GRID_SIZE, 0.8, g.z * GRID_SIZE);

        const dToPac = mesh.position.distanceTo(refs.current.pacman!.position);
        if (dToPac < 1.2) {
          onLifeLoss();
          p.x = 9; p.z = 15;
          g.x = 9; g.z = 9;
        }
      });

      // 5. Mouth Animation
      if (stateRef.current.mouthOpening) {
        stateRef.current.mouthAngle += 0.15;
        if (stateRef.current.mouthAngle >= 0.8) stateRef.current.mouthOpening = false;
      } else {
        stateRef.current.mouthAngle -= 0.15;
        if (stateRef.current.mouthAngle <= 0) stateRef.current.mouthOpening = true;
      }
      refs.current.pacman.scale.set(1 + stateRef.current.mouthAngle * 0.2, 1, 1);

      // 6. Camera Follow
      refs.current.camera.position.lerp(new THREE.Vector3(p.x * GRID_SIZE, 30, p.z * GRID_SIZE + 15), 0.05);
      refs.current.camera.lookAt(p.x * GRID_SIZE, 0, p.z * GRID_SIZE);
    };

    refs.current.animationId = requestAnimationFrame(loop);

    return () => {
      if (refs.current.animationId) cancelAnimationFrame(refs.current.animationId);
      if (refs.current.renderer) {
        refs.current.renderer.dispose();
        containerRef.current?.removeChild(refs.current.renderer.domElement);
      }
      if (refs.current.cameraUtil) refs.current.cameraUtil.stop();
      if (refs.current.hands) refs.current.hands.close();
      refs.current.initialized = false;
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (!refs.current.renderer || !refs.current.camera) return;
      refs.current.camera.aspect = window.innerWidth / window.innerHeight;
      refs.current.camera.updateProjectionMatrix();
      refs.current.renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return <div ref={containerRef} className="w-full h-full" />;
};

export default GameScene;
