import React, { useRef, Suspense, useEffect, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { PerspectiveCamera, Stars } from '@react-three/drei';
import * as THREE from 'three';
import UFO from './UFO';
import PipeSystem, { PipeSegment } from './PipeSystem';
import ParticleSystem, { ParticleSystemRef } from './ParticleSystem';
import { GameState } from '../types';

const UFO_JUMP_VELOCITY = 6;
const GRAVITY = -15;
const UFO_RADIUS = 0.8;
const COIN_RADIUS = 0.5;

interface SceneProps {
  gameState: GameState;
  setGameState: (state: GameState) => void;
  level: number;
  onPipePass: () => void;
  onCoinCollect: () => void;
  onTrapHit: () => void;
  onCrash: () => void;
  onFlap: () => void;
  flapRef: React.MutableRefObject<() => void>;
}

const Scene: React.FC<SceneProps> = (props) => {
  const { gameState, setGameState, level, onPipePass, onCoinCollect, onTrapHit, onCrash, onFlap, flapRef } = props;

  const ufoRef = useRef<THREE.Group>(null!);
  const pipeSystemRef = useRef<{ movePipes: (delta: number, onPipePass: () => void) => void; segments: PipeSegment[] }>(null!);
  const particleSystemRef = useRef<ParticleSystemRef>(null!);
  
  const ufoVelocity = useRef(0);
  const ufoPosition = useRef(new THREE.Vector3(0, 2, 0));

  const cameraRef = useRef<THREE.PerspectiveCamera>(null!);
  // New position for landscape, approximately 5 degrees more to the right
  const landscapePos = useRef(new THREE.Vector3(5.0, 2, 8.66)).current;
  // New position for portrait, approximately 5 degrees more to the right (total ~20 degrees)
  const portraitPos = useRef(new THREE.Vector3(3.75, 2.5, 10.31)).current;
  // The camera's look-at target remains fixed vertically for stability.
  const lookAtTarget = useRef(new THREE.Vector3(0, 2, 0)).current;


  const resetGame = () => {
    ufoPosition.current.set(0, 2, 0);
    ufoVelocity.current = 0;
    if (ufoRef.current) {
      ufoRef.current.position.copy(ufoPosition.current);
      ufoRef.current.rotation.set(0, 0, 0);
    }
  };
  
  useEffect(() => {
    if (gameState === 'ready') {
      resetGame();
    }
  }, [gameState]);

  const flap = useCallback(() => {
      ufoVelocity.current = UFO_JUMP_VELOCITY;
      onFlap();
  }, [onFlap]);

  useEffect(() => {
      flapRef.current = flap;
  }, [flapRef, flap]);

  const victoryAnimProgress = useRef(0);
  useEffect(() => {
      if (gameState === 'levelComplete') {
          victoryAnimProgress.current = 0;
      }
  }, [gameState]);

  useFrame((state, delta) => {
    // Camera Logic - runs every frame to smoothly adapt to orientation changes
    if (cameraRef.current) {
      const aspect = state.size.width / state.size.height;
      const targetPos = aspect < 1 ? portraitPos : landscapePos; // aspect < 1 is portrait
      cameraRef.current.position.lerp(targetPos, delta * 2);
      cameraRef.current.lookAt(lookAtTarget);
    }

    if (gameState === 'levelComplete') {
        if (ufoRef.current && victoryAnimProgress.current <= 1) {
            victoryAnimProgress.current += delta * 0.5; // ~2 seconds animation
            ufoRef.current.position.z -= delta * 15;
            ufoRef.current.position.y += delta * 2;
            ufoRef.current.rotation.x = -Math.PI / 8;
        }
        return;
    }
    if (gameState !== 'playing') return;
    if (!ufoRef.current || !pipeSystemRef.current) return;

    // UFO physics
    ufoVelocity.current += GRAVITY * delta;
    ufoPosition.current.y += ufoVelocity.current * delta;

    if (ufoPosition.current.y > 8) {
        ufoPosition.current.y = 8;
        ufoVelocity.current = 0;
    }
    if (ufoPosition.current.y < -8) {
      onCrash();
      return;
    }
    
    ufoRef.current.position.y = ufoPosition.current.y;
    ufoRef.current.rotation.x = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, ufoVelocity.current * 0.1));

    pipeSystemRef.current.movePipes(delta, onPipePass);
    
    const ufoBox = new THREE.Box3().setFromObject(ufoRef.current);
    
    for (const segment of pipeSystemRef.current.segments) {
        // Pipe collision
        for (const pipe of segment.pipes) {
            const pipeBox = new THREE.Box3().setFromObject(pipe, true);
            if (ufoBox.intersectsBox(pipeBox)) {
                onCrash();
                return;
            }
        }
        
        // Coin/Trap collision
        if (segment.coin.visible) {
            const coinPosition = new THREE.Vector3();
            segment.coin.getWorldPosition(coinPosition);
            
            if (ufoPosition.current.distanceTo(coinPosition) < UFO_RADIUS + COIN_RADIUS) {
                segment.coin.visible = false;
                if(segment.isTrap) {
                    onTrapHit();
                    particleSystemRef.current?.trigger(coinPosition, new THREE.Color('red'), 30);
                } else {
                    onCoinCollect();
                    particleSystemRef.current?.trigger(coinPosition, new THREE.Color('gold'), 30);
                }
            }
        }
    }
  });

  return (
    <Suspense fallback={null}>
      <ambientLight intensity={0.5} />
      <pointLight position={[10, 10, 10]} intensity={1} />
      <directionalLight position={[-10, 10, 5]} intensity={0.8} castShadow />

      <PerspectiveCamera 
        ref={cameraRef}
        makeDefault 
        position={[4.23, 2, 9.06]} 
        fov={75} 
      />
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />

      <UFO ref={ufoRef} gameState={gameState} />
      <PipeSystem ref={pipeSystemRef} level={level} gameState={gameState} />
      <ParticleSystem ref={particleSystemRef} />
    </Suspense>
  );
};

export default Scene;