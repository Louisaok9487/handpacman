
import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { GameStatus } from './types';
import GameScene from './components/GameScene';

const App: React.FC = () => {
  const [status, setStatus] = useState<GameStatus>(GameStatus.IDLE);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [debugText, setDebugText] = useState("Wait for camera...");
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleStartGame = () => {
    setScore(0);
    setLives(3);
    setStatus(GameStatus.LOADING);
  };

  const handleStatusChange = useCallback((newStatus: GameStatus) => {
    setStatus(newStatus);
  }, []);

  const handleScoreUpdate = useCallback((newScore: number) => {
    setScore(prev => prev + newScore);
  }, []);

  const handleLifeLoss = useCallback(() => {
    setLives(prev => {
      const next = prev - 1;
      if (next <= 0) setStatus(GameStatus.GAMEOVER);
      return Math.max(0, next);
    });
  }, []);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden select-none">
      {/* Three.js Game Canvas Container */}
      <div id="canvas-container" className="absolute inset-0">
        {(status === GameStatus.PLAYING || status === GameStatus.LOADING || status === GameStatus.GAMEOVER || status === GameStatus.WON) && (
          <GameScene 
            videoRef={videoRef}
            status={status}
            onStatusChange={handleStatusChange}
            onScoreUpdate={handleScoreUpdate}
            onLifeLoss={handleLifeLoss}
            onDebugUpdate={setDebugText}
          />
        )}
      </div>

      {/* UI Overlay */}
      <div id="ui-layer" className="flex flex-col p-6 pointer-events-none">
        <div className="flex justify-between items-start w-full">
          <div className="bg-black/60 backdrop-blur-md p-4 rounded-xl border border-yellow-500/30">
            <h1 className="text-2xl font-black text-yellow-400 uppercase tracking-widest">HAND-PAC 3D</h1>
            <div className="flex items-center gap-2">
               <div className={`w-2 h-2 rounded-full ${debugText.includes("ACTIVE") ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
               <p className="text-sm text-gray-300 font-medium">{debugText}</p>
            </div>
          </div>

          <div className="flex gap-4">
            <div className="bg-black/60 backdrop-blur-md px-6 py-2 rounded-xl border border-blue-500/30 text-center">
              <span className="text-xs uppercase text-blue-300 block">Score</span>
              <span className="text-2xl font-mono font-bold text-white">{score}</span>
            </div>
            <div className="bg-black/60 backdrop-blur-md px-6 py-2 rounded-xl border border-red-500/30 text-center">
              <span className="text-xs uppercase text-red-300 block">Lives</span>
              <div className="flex gap-1 justify-center mt-1">
                {Array.from({ length: lives }).map((_, i) => (
                  <div key={i} className="w-4 h-4 rounded-full bg-yellow-400 animate-pulse" />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Game State Overlays */}
        {(status === GameStatus.IDLE || status === GameStatus.GAMEOVER || status === GameStatus.WON) && (
          <div className="flex-1 flex items-center justify-center">
            <div className="bg-black/90 backdrop-blur-xl p-8 md:p-12 rounded-3xl border-2 border-yellow-400 shadow-[0_0_60px_rgba(250,204,21,0.25)] text-center pointer-events-auto max-w-2xl">
              <h2 className="text-5xl md:text-7xl font-black text-yellow-400 mb-6 italic tracking-tighter">
                {status === GameStatus.IDLE ? 'MISSION START' : status === GameStatus.WON ? 'LEVEL CLEARED' : 'GAME OVER'}
              </h2>
              
              {status !== GameStatus.IDLE && (
                <p className="text-white text-3xl mb-8 font-bold">Total Points: {score}</p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 text-left">
                <div className="bg-white/5 p-4 rounded-2xl border border-white/10">
                  <h3 className="text-yellow-400 font-bold mb-2 flex items-center gap-2">
                    <span className="bg-yellow-400 text-black w-6 h-6 rounded-full flex items-center justify-center text-xs">1</span>
                    The Gesture
                  </h3>
                  <p className="text-gray-300 text-sm leading-relaxed">
                    Raise your hand and point with your <span className="text-yellow-400 font-bold underline">Index Finger</span>. 
                    The camera will track your fingertip like a virtual joystick.
                  </p>
                </div>
                <div className="bg-white/5 p-4 rounded-2xl border border-white/10">
                  <h3 className="text-blue-400 font-bold mb-2 flex items-center gap-2">
                    <span className="bg-blue-400 text-black w-6 h-6 rounded-full flex items-center justify-center text-xs">2</span>
                    How to Move
                  </h3>
                  <p className="text-gray-300 text-sm leading-relaxed">
                    Move your finger toward the <b>Left, Right, Top, or Bottom</b> of your webcam frame to steer Pac-Man. Keep it centered to stop.
                  </p>
                </div>
              </div>

              <button 
                onClick={handleStartGame}
                className="group bg-yellow-400 hover:bg-yellow-300 text-black font-black py-5 px-16 rounded-full text-3xl transition-all transform hover:scale-105 active:scale-95 shadow-[0_0_30px_rgba(250,204,21,0.4)]"
              >
                {status === GameStatus.IDLE ? 'I\'M READY' : 'PLAY AGAIN'}
                <span className="block text-[10px] opacity-60 font-normal mt-1 tracking-widest uppercase group-hover:opacity-100">Click to start tracking</span>
              </button>
            </div>
          </div>
        )}

        {/* Webcam Preview in Corner */}
        <div className="absolute bottom-6 right-6 w-56 h-40 bg-gray-900 rounded-2xl border-4 border-blue-500/50 overflow-hidden shadow-2xl transition-all duration-300">
          <video 
            ref={videoRef} 
            className="w-full h-full object-cover scale-x-[-1]" 
            autoPlay 
            muted 
            playsInline 
          />
          <div className="absolute inset-0 border-2 border-white/10 pointer-events-none" />
          
          {/* Visual Overlay showing center crosshair for guidance */}
          <div className="absolute inset-0 flex items-center justify-center opacity-20 pointer-events-none">
             <div className="w-full h-[1px] bg-white" />
             <div className="h-full w-[1px] bg-white absolute" />
          </div>
          
          <div className="absolute inset-0 flex items-end justify-center pb-2 pointer-events-none">
            <span className="text-[10px] bg-black/70 px-3 py-1 rounded-full text-white font-bold uppercase tracking-widest border border-white/20">
              {debugText.includes("ACTIVE") ? "Tracking On" : "Show Hand"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
