export interface GameAssetPrompts {
  mapBackground: string;
  playerSprite: string;
  enemySprites: string[];
  treasureSprites: string[];
  collisionMap: string;
}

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
    // Create a simple hash of the prompt
    let hash = 0;
    for (let i = 0; i < combined.length; i++) {
      const char = combined.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return `img_cache_${Math.abs(hash).toString(36)}`;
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

  private createThemePrompt(basePrompt: string): string {
    const themeContext = this.mcpSummary
      ? `Based on this theme: "${this.mcpSummary.substring(0, 200)}..."`
      : "In a classical physics-inspired fantasy setting with Newtonian mechanics";

    return `${themeContext}. ${basePrompt}. Digital art style, game asset, clean background, high quality, detailed.`;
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
        'Top-down view of a mystical forest clearing with ancient trees, stone pathways, and magical elements. Suitable for a 2D game map background, 800x600 dimensions',
        '1024x1024'
      );

      // Generate player sprite
      console.log('Generating player sprite...');
      results.playerSprite = await this.generateImage(
        'Top-down view of a heroic character, knight or adventurer, centered, 32x32 pixel art style, transparent background, suitable for game sprite',
        '1024x1024'
      );

      // Generate enemy sprites
      console.log('Generating enemy sprites...');
      const enemyPrompts = [
        'Top-down view of a slime creature, gelatinous monster, 32x32 pixel art style, transparent background, suitable for game sprite',
        'Top-down view of a goblin warrior, small green creature with weapon, 32x32 pixel art style, transparent background, suitable for game sprite'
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
        'Top-down view of a wooden treasure chest, ornate design, 32x32 pixel art style, transparent background, suitable for game sprite',
        'Top-down view of a magical sword, glowing blade, 32x32 pixel art style, transparent background, suitable for game sprite',
        'Top-down view of a health potion, red liquid in glass bottle, 32x32 pixel art style, transparent background, suitable for game sprite'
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
        'Black and white collision map for the forest clearing, white areas are walkable paths, black areas are obstacles like trees and rocks, top-down view, high contrast',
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
        prompt = customPrompt || 'Top-down view of a heroic character, knight or adventurer, centered, 32x32 pixel art style, transparent background';
        size = '1024x1024';
        break;
      case 'enemy':
        prompt = customPrompt || 'Top-down view of a fantasy monster or creature, 32x32 pixel art style, transparent background';
        size = '1024x1024';
        break;
      case 'treasure':
        prompt = customPrompt || 'Top-down view of a treasure or magical item, 32x32 pixel art style, transparent background';
        size = '1024x1024';
        break;
      case 'map':
        prompt = customPrompt || 'Top-down view of a game world area, fantasy environment, suitable for 2D game background';
        size = '1024x1024';
        break;
    }

    return await this.generateImage(prompt, size);
  }
}

export default ImageGenerationService;