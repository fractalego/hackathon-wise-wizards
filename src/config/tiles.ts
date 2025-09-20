export interface TileType {
  id: string;
  name: string;
  walkable: boolean;
  symbol: string; // Used in GPT-4o room generation
}

export const TILE_TYPES: TileType[] = [
  {
    id: 'grass',
    name: 'Grass',
    walkable: true,
    symbol: '.'
  },
  {
    id: 'stone_floor',
    name: 'Stone Floor',
    walkable: true,
    symbol: '+'
  },
  {
    id: 'dirt_path',
    name: 'Dirt Path',
    walkable: true,
    symbol: '='
  },
  {
    id: 'tree',
    name: 'Tree',
    walkable: false,
    symbol: 'T'
  },
  {
    id: 'rock',
    name: 'Rock',
    walkable: false,
    symbol: 'R'
  },
  {
    id: 'water',
    name: 'Water',
    walkable: false,
    symbol: 'W'
  },
  {
    id: 'wall_stone',
    name: 'Stone Wall',
    walkable: false,
    symbol: '#'
  },
  {
    id: 'door',
    name: 'Door',
    walkable: true,
    symbol: 'D'
  },
  {
    id: 'flower',
    name: 'Flower Patch',
    walkable: true,
    symbol: 'F'
  },
  {
    id: 'sand',
    name: 'Sand',
    walkable: true,
    symbol: 's'
  }
];

export const getTileById = (id: string): TileType | undefined => {
  return TILE_TYPES.find(tile => tile.id === id);
};

export const getTileBySymbol = (symbol: string): TileType | undefined => {
  return TILE_TYPES.find(tile => tile.symbol === symbol);
};

export interface GeneratedTiles {
  [tileId: string]: string; // tile ID -> image URL
}

export interface SpawnPoint {
  x: number;
  y: number;
  type: 'player' | 'enemy';
}

export interface DoorConnection {
  x: number;
  y: number;
  direction: 'north' | 'south' | 'east' | 'west';
  targetRoomId: string;
  targetDoorId?: string;
}

export interface RoomLayout {
  id: string;
  width: number;
  height: number;
  tiles: string[][]; // 2D array of tile symbols
  spawnPoints: SpawnPoint[]; // Player and enemy spawn positions
  doors: DoorConnection[]; // Door positions and connections
}

export interface WorldLayout {
  rooms: RoomLayout[];
  startingRoomId: string;
}