import { GAME_PROMPTS, SINGLE_ASSET_PROMPTS, TILE_PROMPTS, ROOM_LAYOUT_PROMPT, createThemePrompt } from '../config/prompts';
import { TILE_TYPES, GeneratedTiles, RoomLayout, SpawnPoint, WorldLayout } from '../config/tiles';

export interface GeneratedImages {
  mapBackground?: string;
  playerSprite?: string;
  enemySprites: string[];
  treasureSprites: string[];
  collisionMap?: string;
  tiles?: GeneratedTiles;
  worldLayout?: WorldLayout;
}

export class ImageGenerationService {
  private apiKey: string;
  private baseUrl: string = 'https://api.openai.com/v1/images/generations';
  private variationUrl: string = 'https://api.openai.com/v1/images/variations';
  private mcpSummary: string = '';
  private useCaching: boolean;

  constructor() {
    this.apiKey = process.env.OPENAI_TOKEN || '';
    this.useCaching = process.env.CACHED === '1';

    if (!this.apiKey) {
      console.warn('OpenAI API key not found in environment variables');
    }

    if (this.useCaching) {
      console.log('Image caching enabled');
    }
  }

  setMCPSummary(summary: string): void {
    this.mcpSummary = summary;
    console.log(`ImageGenerationService - MCP theme set to: "${summary}"`);
  }

  private getCacheKey(prompt: string, size: string): string {
    // Create a unique cache key based on prompt and size
    const combined = prompt + '_' + size;
    const hash = this.createSimpleHash(combined);
    const cacheKey = `img_cache_${hash}`;
    console.log(`Cache key generated: ${cacheKey}`);
    console.log(`Prompt (first 100 chars): ${prompt.substring(0, 100)}...`);
    console.log(`Size: ${size}`);
    return cacheKey;
  }

  private createSimpleHash(input: string): string {
    // Create a simple hash of the input string
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      const char = input.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(36);
  }

  private hasCachedImages(): boolean {
    if (!this.useCaching) return false;

    try {
      // Check if any image cache exists
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('img_cache_')) {
          console.log(`Found cached image with key: ${key}`);
          return true;
        }
      }
      console.log('No cached images found');
      return false;
    } catch (error) {
      console.warn('Error checking cache:', error);
      return false;
    }
  }

  private getAnyCachedImage(): string | null {
    if (!this.useCaching) return null;

    try {
      // Get any available cached image
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('img_cache_')) {
          const cached = localStorage.getItem(key);
          if (cached) {
            console.log(`Using any available cached image from key: ${key}`);
            return cached;
          }
        }
      }
    } catch (error) {
      console.warn('Error reading from cache:', error);
    }
    return null;
  }

  private getCachedImage(prompt: string, size: string): string | null {
    if (!this.useCaching) return null;

    try {
      const cacheKey = this.getCacheKey(prompt, size);
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        console.log(`Cache HIT for key: ${cacheKey}, prompt: "${prompt.substring(0, 50)}..."`);
        console.log(`Cached URL: ${cached.substring(0, 50)}...`);
        return cached;
      } else {
        console.log(`Cache MISS for key: ${cacheKey}, prompt: "${prompt.substring(0, 50)}..."`);
        // Try to get any cached image instead of generating new
        return this.getAnyCachedImage();
      }
    } catch (error) {
      console.warn('Error reading from cache:', error);
    }
    return null;
  }

  private async saveCachedImage(prompt: string, size: string, imageUrl: string): Promise<void> {
    if (!this.useCaching) return;

    try {
      const cacheKey = this.getCacheKey(prompt, size);

      // Download the image and convert to base64
      console.log(`Downloading image for caching: ${imageUrl.substring(0, 50)}...`);
      const base64Data = await this.downloadAndConvertToBase64(imageUrl);

      localStorage.setItem(cacheKey, base64Data);
      console.log(`SAVED to cache as base64 - Key: ${cacheKey}, prompt: "${prompt.substring(0, 50)}..."`);
      console.log(`Base64 data length: ${base64Data.length}`);
    } catch (error) {
      console.warn('Error saving to cache:', error);
      // Clear some cache if storage is full
      if (error instanceof DOMException && error.code === DOMException.QUOTA_EXCEEDED_ERR) {
        this.clearOldCache();
        // Try again
        try {
          const base64Data = await this.downloadAndConvertToBase64(imageUrl);
          const cacheKey = this.getCacheKey(prompt, size);
          localStorage.setItem(cacheKey, base64Data);
        } catch (retryError) {
          console.warn('Failed to cache after clearing old cache:', retryError);
        }
      }
    }
  }

  private async downloadAndConvertToBase64(imageUrl: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';

      img.onload = () => {
        try {
          // Create canvas to convert image to base64
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');

          if (!ctx) {
            reject(new Error('Could not get canvas context'));
            return;
          }

          canvas.width = img.width;
          canvas.height = img.height;
          ctx.drawImage(img, 0, 0);

          // Convert to base64 with good compression
          const base64Data = canvas.toDataURL('image/jpeg', 0.8);
          resolve(base64Data);
        } catch (error) {
          reject(error);
        }
      };

      img.onerror = () => {
        reject(new Error(`Failed to load image: ${imageUrl}`));
      };

      img.src = imageUrl;
    });
  }

  private clearOldCache(): void {
    try {
      // Remove oldest cached images (simple FIFO by removing first 10 cache entries)
      const cacheKeys = Object.keys(localStorage).filter(key => key.startsWith('img_cache_'));
      const keysToRemove = cacheKeys.slice(0, Math.min(10, cacheKeys.length));
      keysToRemove.forEach(key => localStorage.removeItem(key));
      console.log(`Cleared ${keysToRemove.length} old cached images`);
    } catch (error) {
      console.warn('Error clearing cache:', error);
    }
  }

  public clearAllCache(): void {
    try {
      const cacheKeys = Object.keys(localStorage).filter(key => key.startsWith('img_cache_'));
      cacheKeys.forEach(key => localStorage.removeItem(key));
      console.log(`Cleared all ${cacheKeys.length} cached images`);
    } catch (error) {
      console.warn('Error clearing all cache:', error);
    }
  }

  private generateMovementHeatmap(width: number = 1024, height: number = 1024): string {
    // Check cache first
    const heatmapCacheKey = `heatmap_${width}x${height}`;
    const cachedHeatmap = this.getCachedImage(heatmapCacheKey, `${width}x${height}`);

    if (cachedHeatmap) {
      console.log('Loading cached heatmap');
      return cachedHeatmap;
    }

    console.log('Generating new heatmap');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Could not create canvas context');
    }

    // Fill with white (walkable areas)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // Add black obstacles (non-walkable areas)
    ctx.fillStyle = '#000000';

    // Create a reasonable game layout
    // Border walls
    ctx.fillRect(0, 0, width, 50); // Top border
    ctx.fillRect(0, height - 50, width, 50); // Bottom border
    ctx.fillRect(0, 0, 50, height); // Left border
    ctx.fillRect(width - 50, 0, 50, height); // Right border

    // Interior obstacles - trees, rocks, etc.
    const obstacles = [
      // Large tree clusters
      { x: 150, y: 150, w: 120, h: 120 },
      { x: 700, y: 200, w: 100, h: 100 },
      { x: 300, y: 600, w: 80, h: 80 },
      { x: 800, y: 700, w: 90, h: 90 },

      // Rock formations
      { x: 500, y: 300, w: 60, h: 40 },
      { x: 200, y: 450, w: 70, h: 50 },
      { x: 650, y: 500, w: 50, h: 60 },

      // Water/pit obstacles
      { x: 400, y: 150, w: 100, h: 30 },
      { x: 150, y: 800, w: 120, h: 40 },
    ];

    obstacles.forEach(obs => {
      // Make obstacles slightly rounded
      ctx.beginPath();
      ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 10);
      ctx.fill();
    });

    // Create central clear path (corridor)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(450, 100, 100, height - 200);
    ctx.fillRect(100, 450, width - 200, 100);

    const heatmapDataUrl = canvas.toDataURL('image/png');

    // Save to cache in background
    this.saveCachedImage(heatmapCacheKey, `${width}x${height}`, heatmapDataUrl).catch(error => {
      console.warn('Failed to cache heatmap:', error);
    });

    return heatmapDataUrl;
  }

  private async dataUrlToBlob(dataUrl: string): Promise<Blob> {
    const response = await fetch(dataUrl);
    return response.blob();
  }


  async generateBackgroundWithCollisionMap(): Promise<{ background: string; collisionMap: string }> {
    try {
      // Step 1: Generate the beautiful background first
      console.log('Generating background landscape...');
      const backgroundUrl = await this.generateImage(
        'Top-down view of a mystical forest clearing with ancient trees, stone pathways, and magical elements. Suitable for a 2D game map background, 800x600 dimensions',
        '1024x1024'
      );

      // Check cache for collision map based on background
      const backgroundHash = this.createSimpleHash(backgroundUrl.substring(0, 100));
      const collisionCacheKey = `collision_${backgroundHash}_${this.mcpSummary.substring(0, 30)}`;
      const cachedCollisionMap = this.getCachedImage(collisionCacheKey, '1024x1024');

      if (cachedCollisionMap) {
        console.log('Using cached collision map for background');
        return {
          background: backgroundUrl,
          collisionMap: cachedCollisionMap
        };
      }

      // Step 2: Download background and convert to blob for variation API
      const backgroundResponse = await fetch(backgroundUrl);
      const backgroundBlob = await backgroundResponse.blob();

      // Step 3: Use OpenAI variation API to create black/white collision map
      console.log('Creating black/white collision map from background using variation API...');

      const formData = new FormData();
      formData.append('image', backgroundBlob, 'background.png');
      formData.append('n', '1');
      formData.append('size', '1024x1024');

      const response = await fetch(this.variationUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: formData
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('OpenAI Variation API error details:', errorText);
        throw new Error(`OpenAI Variation API error: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const data = await response.json();

      if (data.data && data.data.length > 0) {
        const collisionMapUrl = data.data[0].url;
        console.log('OpenAI Variation API SUCCESS - Collision Map URL:', collisionMapUrl);

        // Save collision map to cache in background
        this.saveCachedImage(collisionCacheKey, '1024x1024', collisionMapUrl).catch(error => {
          console.warn('Failed to cache collision map:', error);
        });

        console.log('Returning - Background type:', typeof backgroundUrl);
        console.log('Returning - Collision Map type:', typeof collisionMapUrl);

        return {
          background: backgroundUrl,
          collisionMap: collisionMapUrl
        };
      } else {
        throw new Error('No collision map generated');
      }

    } catch (error) {
      console.error('Error generating background with collision map:', error);
      // Fallback to programmatic heatmap
      const fallbackHeatmap = this.generateMovementHeatmap();
      return {
        background: fallbackHeatmap,
        collisionMap: fallbackHeatmap
      };
    }
  }

  private createThemePrompt(basePrompt: string): string {
    return createThemePrompt(basePrompt, this.mcpSummary);
  }

  async generateTiles(): Promise<GeneratedTiles> {
    const tiles: GeneratedTiles = {};

    console.log('Generating tiles...');

    for (const tileType of TILE_TYPES) {
      try {
        console.log(`Generating tile: ${tileType.name}`);
        const tilePrompt = TILE_PROMPTS[tileType.id as keyof typeof TILE_PROMPTS];
        const tileUrl = await this.generateImage(tilePrompt, '1024x1024');
        tiles[tileType.id] = tileUrl;
        console.log(`Generated ${tileType.name} tile:`, tileUrl);
      } catch (error) {
        console.error(`Failed to generate tile ${tileType.name}:`, error);
      }
    }

    return tiles;
  }

  async generateWorldLayout(): Promise<WorldLayout> {
    console.log('Generating connected world layout...');

    // Create deterministic room connections
    const rooms: RoomLayout[] = [];

    // Room 1: Forest theme - Starting room with door to the south
    const room1: RoomLayout = {
      id: 'room1',
      width: 20,
      height: 15,
      tiles: this.generateRoomTiles(20, 15, [{ side: 'south', position: 10 }], 'forest'),
      spawnPoints: [
        { x: 3 * 32 + 16, y: 3 * 32 + 16, type: 'enemy' },
        { x: 16 * 32 + 16, y: 5 * 32 + 16, type: 'enemy' }
      ],
      doors: [{ x: 10, y: 14, direction: 'south', targetRoomId: 'room2' }]
    };

    // Room 2: Dungeon theme - Connected to room1 (north) and room3 (east)
    const room2: RoomLayout = {
      id: 'room2',
      width: 20,
      height: 15,
      tiles: this.generateRoomTiles(20, 15, [
        { side: 'north', position: 10 },
        { side: 'east', position: 7 }
      ], 'dungeon'),
      spawnPoints: [
        { x: 5 * 32 + 16, y: 8 * 32 + 16, type: 'enemy' },
        { x: 14 * 32 + 16, y: 11 * 32 + 16, type: 'enemy' },
        { x: 8 * 32 + 16, y: 4 * 32 + 16, type: 'enemy' }
      ],
      doors: [
        { x: 10, y: 0, direction: 'north', targetRoomId: 'room1' },
        { x: 19, y: 7, direction: 'east', targetRoomId: 'room3' }
      ]
    };

    // Room 3: Beach theme - Connected to room2 (west) and room4 (south)
    const room3: RoomLayout = {
      id: 'room3',
      width: 20,
      height: 15,
      tiles: this.generateRoomTiles(20, 15, [
        { side: 'west', position: 7 },
        { side: 'south', position: 12 }
      ], 'beach'),
      spawnPoints: [
        { x: 6 * 32 + 16, y: 6 * 32 + 16, type: 'enemy' },
        { x: 15 * 32 + 16, y: 9 * 32 + 16, type: 'enemy' }
      ],
      doors: [
        { x: 0, y: 7, direction: 'west', targetRoomId: 'room2' },
        { x: 12, y: 14, direction: 'south', targetRoomId: 'room4' }
      ]
    };

    // Room 4: Stone castle theme - Final room connected to room3 (north)
    const room4: RoomLayout = {
      id: 'room4',
      width: 20,
      height: 15,
      tiles: this.generateRoomTiles(20, 15, [{ side: 'north', position: 12 }], 'stone'),
      spawnPoints: [
        { x: 4 * 32 + 16, y: 4 * 32 + 16, type: 'enemy' },
        { x: 10 * 32 + 16, y: 8 * 32 + 16, type: 'enemy' },
        { x: 16 * 32 + 16, y: 6 * 32 + 16, type: 'enemy' },
        { x: 12 * 32 + 16, y: 11 * 32 + 16, type: 'enemy' }
      ],
      doors: [{ x: 12, y: 0, direction: 'north', targetRoomId: 'room3' }]
    };

    rooms.push(room1, room2, room3, room4);

    return {
      rooms: rooms,
      startingRoomId: 'room1'
    };
  }

  private generateRoomTiles(width: number, height: number, doors: { side: 'north' | 'south' | 'east' | 'west', position: number }[], roomStyle: string = 'forest'): string[][] {
    const tiles: string[][] = [];

    // Define room styles with different tile sets
    const roomStyles: { [key: string]: { floor: string[], obstacles: string[], decoration?: string } } = {
      forest: {
        floor: ['.', '.', '.', '.', '.'], // Mostly grass
        obstacles: ['T', 'T', 'R'], // Trees and rocks
        decoration: 'F' // Flowers
      },
      dungeon: {
        floor: ['=', '=', '=', '+'], // Stone floor and dirt
        obstacles: ['R', 'R', 'W'], // Rocks and water puddles
        decoration: undefined // No decoration in dungeons
      },
      beach: {
        floor: ['s', 's', '.', 's'], // Sand and some grass
        obstacles: ['R', 'W', 'W'], // Rocks and water
        decoration: 'F' // Some flowers
      },
      stone: {
        floor: ['=', '=', '+', '='], // Stone and dirt paths
        obstacles: ['R', 'T', 'R'], // Mostly rocks, some trees
        decoration: undefined
      }
    };

    const style = roomStyles[roomStyle] || roomStyles.forest;

    // First, create basic room with walls and doors
    for (let y = 0; y < height; y++) {
      const row: string[] = [];
      for (let x = 0; x < width; x++) {
        // Walls around edges
        if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
          // Check if this position should be a door
          let isDoor = false;
          for (const door of doors) {
            if (door.side === 'north' && y === 0 && x === door.position) isDoor = true;
            if (door.side === 'south' && y === height - 1 && x === door.position) isDoor = true;
            if (door.side === 'west' && x === 0 && y === door.position) isDoor = true;
            if (door.side === 'east' && x === width - 1 && y === door.position) isDoor = true;
          }

          row.push(isDoor ? 'D' : '#');
        } else {
          // Use style-specific floor tiles
          const floorIndex = (x + y * 3) % style.floor.length;
          row.push(style.floor[floorIndex]);
        }
      }
      tiles.push(row);
    }

    // Now add obstacles ensuring no more than 3 in a row
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        // Determine if we should place an obstacle here
        const shouldPlaceObstacle = ((x + y) % 7 === 0) || ((x * y) % 11 === 0);

        if (shouldPlaceObstacle) {
          // Check horizontal constraint (no more than 3 obstacles in a row)
          let horizontalObstacles = 0;

          // Count obstacles to the left
          for (let i = 1; i <= 3 && x - i >= 1; i++) {
            const tile = tiles[y][x - i];
            if (style.obstacles.includes(tile)) {
              horizontalObstacles++;
            } else {
              break;
            }
          }

          // If there are already 3 obstacles to the left, skip
          if (horizontalObstacles >= 3) {
            continue;
          }

          // Check vertical constraint
          let verticalObstacles = 0;

          // Count obstacles above
          for (let i = 1; i <= 3 && y - i >= 1; i++) {
            const tile = tiles[y - i][x];
            if (style.obstacles.includes(tile)) {
              verticalObstacles++;
            } else {
              break;
            }
          }

          // If there are already 3 obstacles above, skip
          if (verticalObstacles >= 3) {
            continue;
          }

          // Place obstacle from room style
          const obstacleIndex = (x + y) % style.obstacles.length;
          tiles[y][x] = style.obstacles[obstacleIndex];
        }

        // Add decorative elements if style has them
        if (style.decoration && (x + y * 2) % 19 === 0 && style.floor.includes(tiles[y][x])) {
          tiles[y][x] = style.decoration;
        }
      }
    }

    return tiles;
  }

  async generateImage(prompt: string, size: '1024x1024' | '1024x1792' | '1792x1024' = '1024x1024'): Promise<string> {
    try {
      const fullPrompt = this.createThemePrompt(prompt);

      // Check cache first - prioritize exact match
      const cachedImage = this.getCachedImage(fullPrompt, size);
      if (cachedImage) {
        return cachedImage;
      }

      // Only generate new images if cache is completely empty
      if (!this.hasCachedImages()) {
        console.log(`No cached images found - generating new image with prompt: "${fullPrompt.substring(0, 100)}..."`);

        const response = await fetch(this.baseUrl, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'dall-e-3',
            prompt: this.createThemePrompt(prompt),
            n: 1,
            size: size,
            quality: 'standard',
            response_format: 'url'
          })
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error('OpenAI API error details:', errorText);
          throw new Error(`OpenAI API error: ${response.status} ${response.statusText} - ${errorText}`);
        }

        const data = await response.json();

        if (data.data && data.data.length > 0) {
          const imageUrl = data.data[0].url;
          // Save to cache in background
          this.saveCachedImage(fullPrompt, size, imageUrl).catch(error => {
            console.warn('Failed to cache image:', error);
          });
          return imageUrl;
        } else {
          throw new Error('No image generated');
        }
      } else {
        // Cache exists but no exact match - return any cached image
        console.log('Cache exists but no exact match - using any available cached image');
        const anyImage = this.getAnyCachedImage();
        if (anyImage) {
          return anyImage;
        } else {
          throw new Error('Cache check failed - no images available');
        }
      }
    } catch (error) {
      console.error('Error generating image:', error);
      throw error;
    }
  }

  async generateGameAssets(): Promise<GeneratedImages> {
    const results: GeneratedImages = {
      enemySprites: [],
      treasureSprites: []
    };

    try {
      console.log('Generating game assets with theme:', this.mcpSummary.substring(0, 100) + '...');

      // Generate map background
      console.log('Generating map background...');
      results.mapBackground = await this.generateImage(
        GAME_PROMPTS.mapBackground,
        '1024x1024'
      );

      // Generate player sprite
      console.log('Generating player sprite...');
      results.playerSprite = await this.generateImage(
        GAME_PROMPTS.playerSprite,
        '1024x1024'
      );

      // Generate enemy sprites
      console.log('Generating enemy sprites...');
      const enemyPrompts = [
        GAME_PROMPTS.enemySprites.slime,
        GAME_PROMPTS.enemySprites.goblin
      ];

      for (const prompt of enemyPrompts) {
        try {
          const enemyUrl = await this.generateImage(prompt, '1024x1024');
          results.enemySprites.push(enemyUrl);
        } catch (error) {
          console.error('Failed to generate enemy sprite:', error);
        }
      }

      // Generate treasure sprites
      console.log('Generating treasure sprites...');
      const treasurePrompts = [
        GAME_PROMPTS.treasureSprites.chest,
        GAME_PROMPTS.treasureSprites.sword,
        GAME_PROMPTS.treasureSprites.potion
      ];

      for (const prompt of treasurePrompts) {
        try {
          const treasureUrl = await this.generateImage(prompt, '1024x1024');
          results.treasureSprites.push(treasureUrl);
        } catch (error) {
          console.error('Failed to generate treasure sprite:', error);
        }
      }

      // Generate collision map
      console.log('Generating collision map...');
      results.collisionMap = await this.generateImage(
        GAME_PROMPTS.collisionMap,
        '1024x1024'
      );

      console.log('Asset generation complete!');
      return results;

    } catch (error) {
      console.error('Error generating game assets:', error);
      throw error;
    }
  }

  async generateSingleAsset(type: 'player' | 'enemy' | 'treasure' | 'map', customPrompt?: string): Promise<string> {
    let prompt = '';
    let size: '1024x1024' | '1024x1792' | '1792x1024' = '1024x1024';

    switch (type) {
      case 'player':
        prompt = customPrompt || SINGLE_ASSET_PROMPTS.player;
        size = '1024x1024';
        break;
      case 'enemy':
        prompt = customPrompt || SINGLE_ASSET_PROMPTS.enemy;
        size = '1024x1024';
        break;
      case 'treasure':
        prompt = customPrompt || SINGLE_ASSET_PROMPTS.treasure;
        size = '1024x1024';
        break;
      case 'map':
        prompt = customPrompt || SINGLE_ASSET_PROMPTS.map;
        size = '1024x1024';
        break;
    }

    return await this.generateImage(prompt, size);
  }
}

export default ImageGenerationService;