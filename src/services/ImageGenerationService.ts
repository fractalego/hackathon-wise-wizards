import { GAME_PROMPTS, SINGLE_ASSET_PROMPTS, createThemePrompt } from '../config/prompts';

export interface GeneratedImages {
  mapBackground?: string;
  playerSprite?: string;
  enemySprites: string[];
  treasureSprites: string[];
  collisionMap?: string;
}

export class ImageGenerationService {
  private apiKey: string;
  private baseUrl: string = 'https://api.openai.com/v1/images/generations';
  private variationUrl: string = 'https://api.openai.com/v1/images/variations';
  private editUrl: string = 'https://api.openai.com/v1/images/edits';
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
  }

  private getCacheKey(prompt: string, size: string): string {
    // Create a unique cache key based on prompt and size
    const combined = prompt + '_' + size;
    return `img_cache_${this.createSimpleHash(combined)}`;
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
      }
    } catch (error) {
      console.warn('Error reading from cache:', error);
    }
    return null;
  }

  private saveCachedImage(prompt: string, size: string, imageUrl: string): void {
    if (!this.useCaching) return;

    try {
      const cacheKey = this.getCacheKey(prompt, size);
      localStorage.setItem(cacheKey, imageUrl);
      console.log(`SAVED to cache - Key: ${cacheKey}, prompt: "${prompt.substring(0, 50)}..."`);
      console.log(`Saved URL: ${imageUrl.substring(0, 50)}...`);
    } catch (error) {
      console.warn('Error saving to cache:', error);
      // Clear some cache if storage is full
      if (error instanceof DOMException && error.code === DOMException.QUOTA_EXCEEDED_ERR) {
        this.clearOldCache();
        // Try again
        try {
          const cacheKey = this.getCacheKey(prompt, size);
          localStorage.setItem(cacheKey, imageUrl);
        } catch (retryError) {
          console.warn('Failed to cache even after cleanup:', retryError);
        }
      }
    }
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

    // Save to cache
    this.saveCachedImage(heatmapCacheKey, `${width}x${height}`, heatmapDataUrl);

    return heatmapDataUrl;
  }

  private async dataUrlToBlob(dataUrl: string): Promise<Blob> {
    const response = await fetch(dataUrl);
    return response.blob();
  }

  private createTransparencyMask(width: number = 1024, height: number = 1024): string {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Could not create canvas context for mask');
    }

    // Fill with transparent (black in mask = transparent in result)
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    // Create a circular/oval area in the center where the sprite should be (white = keep)
    const centerX = width / 2;
    const centerY = height / 2;
    const radiusX = width * 0.35; // 35% of width
    const radiusY = height * 0.35; // 35% of height

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, 2 * Math.PI);
    ctx.fill();

    return canvas.toDataURL('image/png');
  }

  async refineSprite(originalImageUrl: string, prompt: string): Promise<string> {
    try {
      // Check cache first
      const refineCacheKey = `refined_${this.createSimpleHash(originalImageUrl + prompt)}`;
      const cachedRefined = this.getCachedImage(refineCacheKey, '1024x1024');

      if (cachedRefined) {
        console.log('Loading cached refined sprite');
        return cachedRefined;
      }

      console.log('Refining sprite with transparent background...');

      // Download the original image
      const originalResponse = await fetch(originalImageUrl);
      const originalBlob = await originalResponse.blob();

      // Create transparency mask
      const maskDataUrl = this.createTransparencyMask();
      const maskBlob = await this.dataUrlToBlob(maskDataUrl);

      // Use OpenAI edit API to refine the sprite
      const formData = new FormData();
      formData.append('image', originalBlob, 'original.png');
      formData.append('mask', maskBlob, 'mask.png');
      formData.append('prompt', `${prompt}. Ensure clean transparent background with no artifacts. Center the character/object in the image. Remove any background elements.`);
      formData.append('n', '1');
      formData.append('size', '1024x1024');

      const response = await fetch(this.editUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: formData
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('OpenAI Edit API error details:', errorText);
        throw new Error(`OpenAI Edit API error: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const data = await response.json();

      if (data.data && data.data.length > 0) {
        const refinedUrl = data.data[0].url;
        console.log('OpenAI Edit API SUCCESS - Refined sprite URL:', refinedUrl);

        // Save to cache
        this.saveCachedImage(refineCacheKey, '1024x1024', refinedUrl);

        return refinedUrl;
      } else {
        throw new Error('No refined sprite generated');
      }

    } catch (error) {
      console.error('Error refining sprite:', error);
      // Return original URL if refinement fails
      return originalImageUrl;
    }
  }

  async generateCollisionMapWithLandscape(): Promise<{ heatmap: string; landscape: string }> {
    try {
      // Step 1: Generate the movement heatmap
      console.log('Generating movement heatmap...');
      const heatmapDataUrl = this.generateMovementHeatmap();

      // Check cache for landscape first (use heatmap as part of cache key)
      const heatmapHash = this.createSimpleHash(heatmapDataUrl.substring(0, 100));
      const cacheKey = `variation_${heatmapHash}_${this.mcpSummary.substring(0, 30)}`;
      const cachedLandscape = this.getCachedImage(cacheKey, '1024x1024');

      if (cachedLandscape) {
        return {
          heatmap: heatmapDataUrl,
          landscape: cachedLandscape
        };
      }

      // Step 2: Convert heatmap to blob for upload
      const heatmapBlob = await this.dataUrlToBlob(heatmapDataUrl);

      // Step 3: Use OpenAI variation API to create landscape
      console.log('Creating landscape variation using OpenAI variation API...');

      const formData = new FormData();
      formData.append('image', heatmapBlob, 'heatmap.png');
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
        const landscapeUrl = data.data[0].url;
        console.log('OpenAI Variation API SUCCESS - Landscape URL:', landscapeUrl);

        // Save landscape to cache
        this.saveCachedImage(cacheKey, '1024x1024', landscapeUrl);

        console.log('Returning - Heatmap type:', typeof heatmapDataUrl);
        console.log('Returning - Landscape type:', typeof landscapeUrl);

        return {
          heatmap: heatmapDataUrl,
          landscape: landscapeUrl
        };
      } else {
        throw new Error('No landscape generated');
      }

    } catch (error) {
      console.error('Error generating collision map with landscape:', error);
      // Fallback to just the heatmap
      return {
        heatmap: this.generateMovementHeatmap(),
        landscape: this.generateMovementHeatmap() // Use heatmap as fallback
      };
    }
  }

  private createThemePrompt(basePrompt: string): string {
    return createThemePrompt(basePrompt, this.mcpSummary);
  }

  async generateImage(prompt: string, size: '1024x1024' | '1024x1792' | '1792x1024' = '1024x1024'): Promise<string> {
    try {
      const fullPrompt = this.createThemePrompt(prompt);

      // Check cache first
      const cachedImage = this.getCachedImage(fullPrompt, size);
      if (cachedImage) {
        return cachedImage;
      }

      console.log(`Generating new image with prompt: "${fullPrompt.substring(0, 100)}..."`);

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
        // Save to cache
        this.saveCachedImage(fullPrompt, size, imageUrl);
        return imageUrl;
      } else {
        throw new Error('No image generated');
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