import { Position } from '../models/GameModels';

export class CollisionService {
  private collisionCanvas: HTMLCanvasElement;
  private collisionContext: CanvasRenderingContext2D;
  private collisionData: ImageData | null = null;
  private scale: number = 1;
  private tileWalkableMap: boolean[][] | null = null;
  private tileSize: number = 32;

  constructor() {
    this.collisionCanvas = document.createElement('canvas');
    this.collisionContext = this.collisionCanvas.getContext('2d')!;
  }

  async loadCollisionMap(imageUrl: string, width: number, height: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';

      img.onload = () => {
        this.collisionCanvas.width = img.width;
        this.collisionCanvas.height = img.height;
        this.collisionContext.drawImage(img, 0, 0);
        this.collisionData = this.collisionContext.getImageData(0, 0, img.width, img.height);
        this.scale = width / img.width;
        resolve();
      };

      img.onerror = reject;
      img.src = imageUrl;
    });
  }

  setTileBasedCollision(walkableMap: boolean[][], tileSize: number): void {
    this.tileWalkableMap = walkableMap;
    this.tileSize = tileSize;
    this.collisionData = null; // Clear image-based collision data
  }

  isWalkable(x: number, y: number, radius: number = 16): boolean {
    // Use tile-based collision if available
    if (this.tileWalkableMap) {
      return this.isTileWalkable(x, y, radius);
    }

    // Fallback to image-based collision
    if (!this.collisionData) return true;

    const mapX = Math.floor(x / this.scale);
    const mapY = Math.floor(y / this.scale);
    const checkRadius = Math.ceil(radius / this.scale);

    for (let dy = -checkRadius; dy <= checkRadius; dy++) {
      for (let dx = -checkRadius; dx <= checkRadius; dx++) {
        if (dx * dx + dy * dy <= checkRadius * checkRadius) {
          const checkX = mapX + dx;
          const checkY = mapY + dy;

          if (!this.isPixelWalkable(checkX, checkY)) {
            return false;
          }
        }
      }
    }

    return true;
  }

  private isTileWalkable(x: number, y: number, radius: number = 16): boolean {
    if (!this.tileWalkableMap) return true;

    // Check the tiles around the player position based on radius
    const tileX = Math.floor(x / this.tileSize);
    const tileY = Math.floor(y / this.tileSize);
    const radiusInTiles = Math.ceil(radius / this.tileSize);

    for (let dy = -radiusInTiles; dy <= radiusInTiles; dy++) {
      for (let dx = -radiusInTiles; dx <= radiusInTiles; dx++) {
        const checkTileX = tileX + dx;
        const checkTileY = tileY + dy;

        // Check if tile coordinates are within bounds
        if (checkTileY < 0 || checkTileY >= this.tileWalkableMap.length ||
            checkTileX < 0 || checkTileX >= this.tileWalkableMap[checkTileY].length) {
          return false; // Out of bounds, not walkable
        }

        // If any tile in the radius is not walkable, player can't move there
        if (!this.tileWalkableMap[checkTileY][checkTileX]) {
          const tileWorldX = checkTileX * this.tileSize;
          const tileWorldY = checkTileY * this.tileSize;
          const distance = Math.sqrt(
            Math.pow(x - (tileWorldX + this.tileSize / 2), 2) +
            Math.pow(y - (tileWorldY + this.tileSize / 2), 2)
          );

          if (distance < radius + this.tileSize / 2) {
            return false;
          }
        }
      }
    }

    return true;
  }

  private isPixelWalkable(x: number, y: number): boolean {
    if (!this.collisionData) return true;

    if (x < 0 || x >= this.collisionData.width ||
        y < 0 || y >= this.collisionData.height) {
      return false;
    }

    const index = (y * this.collisionData.width + x) * 4;
    const r = this.collisionData.data[index];
    const g = this.collisionData.data[index + 1];
    const b = this.collisionData.data[index + 2];
    const brightness = (r + g + b) / 3;

    return brightness > 127;
  }

  getValidPosition(from: Position, to: Position, radius: number = 16): Position {
    if (this.isWalkable(to.x, to.y, radius)) {
      return to;
    }

    const steps = 10;
    for (let i = steps - 1; i >= 0; i--) {
      const t = i / steps;
      const testX = from.x + (to.x - from.x) * t;
      const testY = from.y + (to.y - from.y) * t;

      if (this.isWalkable(testX, testY, radius)) {
        return { x: testX, y: testY };
      }
    }

    return from;
  }

  findPath(start: Position, end: Position, radius: number = 16): Position[] {
    if (!this.isWalkable(end.x, end.y, radius)) {
      return [];
    }

    const direct = this.getValidPosition(start, end, radius);
    if (direct.x === end.x && direct.y === end.y) {
      return [end];
    }

    const path: Position[] = [];
    let current = { ...start };
    const stepSize = radius * 2;
    const maxSteps = 100;

    for (let step = 0; step < maxSteps; step++) {
      const dx = end.x - current.x;
      const dy = end.y - current.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < stepSize) {
        path.push(end);
        break;
      }

      const nextX = current.x + (dx / distance) * stepSize;
      const nextY = current.y + (dy / distance) * stepSize;

      const validNext = this.getValidPosition(current, { x: nextX, y: nextY }, radius);

      if (validNext.x === current.x && validNext.y === current.y) {
        const angleOffset = Math.PI / 4;
        for (let a = angleOffset; a < Math.PI * 2; a += angleOffset) {
          const testX = current.x + Math.cos(a) * stepSize;
          const testY = current.y + Math.sin(a) * stepSize;
          const testPos = this.getValidPosition(current, { x: testX, y: testY }, radius);

          if (testPos.x !== current.x || testPos.y !== current.y) {
            validNext.x = testPos.x;
            validNext.y = testPos.y;
            break;
          }
        }

        if (validNext.x === current.x && validNext.y === current.y) {
          break;
        }
      }

      path.push(validNext);
      current = validNext;
    }

    return path;
  }

  getDebugCanvas(): HTMLCanvasElement {
    return this.collisionCanvas;
  }
}

export default CollisionService;