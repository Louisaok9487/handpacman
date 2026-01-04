
export interface Point2D {
  x: number;
  y: number;
}

export enum GameStatus {
  IDLE = 'IDLE',
  LOADING = 'LOADING',
  PLAYING = 'PLAYING',
  GAMEOVER = 'GAMEOVER',
  WON = 'WON'
}

export interface GhostData {
  id: number;
  x: number;
  z: number;
  color: string;
  direction: { x: number; z: number };
}
