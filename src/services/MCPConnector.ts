import { MCP_PROMPTS, EMOJI_PROMPTS } from '../config/prompts';

export class MCPConnector {
  private baseUrl: string;
  private sseEndpoint: string;
  private toolEndpoint: string;
  private openaiApiKey: string;
  private webpageCache: Map<string, string> = new Map();
  private themeCache: Map<string, string> = new Map();
  private emojiCache: Map<string, any> = new Map();

  constructor(baseUrl: string = 'http://localhost:8000') {
    this.baseUrl = baseUrl;
    this.sseEndpoint = `${baseUrl}/sse`;
    this.toolEndpoint = `${baseUrl}/tools/fetch_webpage`;
    this.openaiApiKey = process.env.OPENAI_TOKEN || '';
  }

  async getSummary(): Promise<string> {
    const cacheKey = `${this.baseUrl}_fetch_webpage`;

    try {
      console.log('Fetching webpage content from MCP server...');

      // Check theme cache first
      if (this.themeCache.has(cacheKey)) {
        console.log('Cache HIT: Using cached theme info');
        return this.themeCache.get(cacheKey)!;
      }

      // Step 1: Get webpage content from MCP server (with caching)
      const webpageContent = await this.fetchWebpageContent();

      // Step 2: Process with GPT-4o-mini to extract theme information
      const themeInfo = await this.extractThemeInfo(webpageContent);

      // Cache the processed theme info
      this.themeCache.set(cacheKey, themeInfo);
      console.log('Theme info cached for future use');

      return themeInfo;

    } catch (error) {
      console.error('Failed to get theme info:', error);

      // Fallback theme info
      const fallbackTheme =
        "THEME: Classical Physics\n" +
        "SUMMARY: Newtonian mechanics and fundamental laws of motion governing objects in our universe.\n" +
        "MOST_RELEVANT_LEARNING_POINTS: Laws of motion, gravitational forces, momentum conservation, energy transfer";

      return fallbackTheme;
    }
  }

  private async fetchWebpageContent(): Promise<string> {
    const cacheKey = `${this.baseUrl}_webpage_content`;

    // Check webpage content cache first
    if (this.webpageCache.has(cacheKey)) {
      console.log('Cache HIT: Using cached webpage content');
      return this.webpageCache.get(cacheKey)!;
    }

    try {
      console.log('Calling MCP tool endpoint...');

      // Call the fetch_webpage tool with hardcoded URL
      const requestBody = {
        url: "https://docs.dedaluslabs.ai/server-guidelines"
      };

      console.log('Sending tool call to:', this.toolEndpoint);
      console.log('Tool call payload:', requestBody);

      const response = await fetch(this.toolEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      console.log('HTTP response status:', response.status);
      console.log('HTTP response content-type:', response.headers.get('content-type'));

      if (!response.ok) {
        const errorText = await response.text();
        console.error('HTTP error response:', errorText);
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const responseData = await response.json();
      console.log('Parsed response data:', responseData);

      if (responseData.success && responseData.content) {
        const content = responseData.content;
        console.log('Extracted content from MCP response:', content.substring(0, 200) + '...');
        this.webpageCache.set(cacheKey, content);
        return content;
      } else {
        throw new Error('Invalid response format from MCP server');
      }

    } catch (error) {
      console.error('MCP tool call failed:', error);
      throw new Error('Failed to fetch webpage content from MCP server');
    }
  }

  private async extractThemeInfo(webpageContent: string): Promise<string> {
    // Create cache key based on content hash
    const contentHash = this.createSimpleHash(webpageContent.substring(0, 3000));
    const gptCacheKey = `gpt_theme_${contentHash}`;

    // Check if we already have GPT-4o-mini results for this content
    try {
      const cachedResult = localStorage.getItem(gptCacheKey);
      if (cachedResult) {
        console.log('Cache HIT: Using cached GPT-4o-mini theme extraction');
        return cachedResult;
      }
    } catch (error) {
      console.warn('Error reading GPT cache:', error);
    }

    try {
      console.log('Extracting theme info with GPT-4o-mini...');

      const prompt = MCP_PROMPTS.extractThemeInfo(webpageContent);

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.openaiApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ],
          max_tokens: 300,
          temperature: 0.3
        })
      });

      if (!response.ok) {
        throw new Error(`GPT-4o-mini API error: ${response.status}`);
      }

      const data = await response.json();
      const themeInfo = data.choices[0].message.content.trim();

      console.log('Extracted theme info:', themeInfo);

      // Cache the GPT-4o-mini result
      try {
        localStorage.setItem(gptCacheKey, themeInfo);
        console.log('GPT-4o-mini result cached for future use');
      } catch (cacheError) {
        console.warn('Failed to cache GPT-4o-mini result:', cacheError);
      }

      return themeInfo;

    } catch (error) {
      console.error('Failed to extract theme info with GPT-4o-mini:', error);
      throw error;
    }
  }

  async getTheme(): Promise<string> {
    try {
      const fullThemeInfo = await this.getSummary();
      console.log(`MCPConnector - Full theme info received: "${fullThemeInfo}"`);

      // Extract just the THEME part from the structured response
      const themeMatch = fullThemeInfo.match(/THEME:\s*(.+?)(?:\n|$)/i);
      if (themeMatch && themeMatch[1]) {
        const extractedTheme = themeMatch[1].trim();
        console.log(`MCPConnector - Extracted theme: "${extractedTheme}"`);
        return extractedTheme;
      }

      // Fallback to classical physics if no theme found
      console.log('MCPConnector - No theme found, using fallback');
      return "Classical Physics";
    } catch (error) {
      console.error('Failed to get theme:', error);
      return "Classical Physics";
    }
  }

  async getRawWebpageContent(): Promise<string> {
    try {
      // Use the same method as getSummary but return the raw content instead of processing it
      return await this.fetchWebpageContent();
    } catch (error) {
      console.error('Failed to get raw webpage content:', error);
      return '';
    }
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

  async generateThemeEmojis(theme: string): Promise<any> {
    console.log('🎨 generateThemeEmojis called with theme:', theme);

    // For development: add random element to force variation
    const isDevelopment = window.location.hostname === 'localhost';
    const forceVariation = localStorage.getItem('force_emoji_variation') === 'true';

    if (isDevelopment || forceVariation) {
      // Add random element to theme to force different responses
      const randomSeed = Math.floor(Math.random() * 1000);
      theme = `${theme} (variant ${randomSeed})`;
      console.log('🎲 Development mode: Using variant theme:', theme);
    }

    // Check emoji cache first (but only if we want to use cache)
    if (this.emojiCache.has(theme) && !forceVariation) {
      console.log('⚡ Cache HIT: Using cached emojis for theme:', theme);
      return this.emojiCache.get(theme)!;
    }

    // Check localStorage cache (but add a flag to bypass for testing)
    const cacheKey = `emoji_theme_${theme.replace(/\s+/g, '_')}`;
    const bypassCache = localStorage.getItem('bypass_emoji_cache') === 'true' || forceVariation;

    if (!bypassCache) {
      try {
        const cachedEmojis = localStorage.getItem(cacheKey);
        if (cachedEmojis) {
          const parsedEmojis = JSON.parse(cachedEmojis);
          this.emojiCache.set(theme, parsedEmojis);
          console.log('💾 Cache HIT: Using cached emojis from localStorage for theme:', theme);
          return parsedEmojis;
        }
      } catch (error) {
        console.warn('Error reading emoji cache:', error);
      }
    } else {
      console.log('🚫 Cache bypassed for emoji generation');
    }

    try {
      console.log('Generating theme-based emojis with GPT-4o-mini for theme:', theme);

      const prompt = EMOJI_PROMPTS.selectGameEmojis(theme);

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.openaiApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{
            role: 'user',
            content: prompt
          }],
          max_tokens: 200,
          temperature: 0.3
        })
      });

      if (!response.ok) {
        throw new Error(`GPT-4o-mini API error: ${response.status}`);
      }

      const data = await response.json();
      const emojiResponse = data.choices[0].message.content.trim();

      console.log('Raw emoji response:', emojiResponse);

      // Parse the emoji response
      const emojis = this.parseEmojiResponse(emojiResponse, theme);

      // Cache the results
      this.emojiCache.set(theme, emojis);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(emojis));
        console.log('Emojis cached for theme:', theme);
      } catch (cacheError) {
        console.warn('Failed to cache emojis:', cacheError);
      }

      return emojis;

    } catch (error) {
      console.error('Failed to generate theme emojis:', error);
      // Return fallback emojis
      return this.getFallbackEmojis(theme);
    }
  }

  private parseEmojiResponse(response: string, theme: string): any {
    const emojis: any = {};
    const emojiExplanations: any = {};
    const lines = response.split('\n');

    for (const line of lines) {
      const match = line.match(/^(\w+):\s*(.+)$/);
      if (match) {
        const [, key, emojiLine] = match;

        // Extract just the emoji character(s) from the line
        // This regex finds emoji characters at the start of the text
        const emojiMatch = emojiLine.match(/^([\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F900}-\u{1F9FF}]|[\u{1F018}-\u{1F270}]|[\u{238C}-\u{2454}]|[\u{20D0}-\u{20FF}])+/u);

        if (emojiMatch) {
          emojis[key.toLowerCase()] = emojiMatch[1];

          // Extract explanation if present - look for text after the emoji
          // Remove the emoji from the line to get just the explanation part
          const remainingText = emojiLine.replace(emojiMatch[1], '').trim();

          if (remainingText) {
            // Clean up the explanation text
            let explanation = remainingText;

            // Handle parentheses format: (explanation)
            const parenMatch = explanation.match(/^\((.+)\)$/);
            if (parenMatch) {
              explanation = parenMatch[1];
            }

            // Store explanation if it's meaningful
            if (explanation && explanation.length > 1) {
              emojiExplanations[key.toLowerCase()] = explanation;
            }
          }
        } else {
          // Fallback: just take the first character if no emoji found
          const firstChar = emojiLine.trim().charAt(0);
          emojis[key.toLowerCase()] = firstChar || '❓';

          // Try to extract explanation from fallback
          const restOfLine = emojiLine.trim().substring(1).trim();
          if (restOfLine) {
            emojiExplanations[key.toLowerCase()] = restOfLine.replace(/^\(|\)$/g, '');
          }
        }
      }
    }

    // Store explanations in the emojis object
    emojis._explanations = emojiExplanations;

    console.log('Parsed emojis for theme', theme, ':', emojis);
    console.log('GPT explanations:', emojiExplanations);
    return emojis;
  }

  private getFallbackEmojis(theme: string): any {
    // Enhanced theme-based fallback emojis with more creativity and humor
    const fallbacks: { [key: string]: any } = {
      'physics': {
        player: '🧑‍🔬', enemy1: '🌀', enemy2: '📉', treasure: '🔬',
        wall: '⚫', tree: '📊', rock: '🪨', water: '🌊',
        floor: '📐', path: '🟫', stone: '⬛', sand: '⚛️',
        door: '🚀', decoration: '✨'
      },
      'biology': {
        player: '🧬', enemy1: '🦠', enemy2: '🧟', treasure: '🔬',
        wall: '🌿', tree: '🌳', rock: '🦴', water: '💧',
        floor: '🟢', path: '🟫', stone: '⬛', sand: '🧫',
        door: '🧪', decoration: '🌸'
      },
      'chemistry': {
        player: '⚗️', enemy1: '💥', enemy2: '☠️', treasure: '💎',
        wall: '🧱', tree: '🌡️', rock: '⚗️', water: '🧪',
        floor: '🟫', path: '🟦', stone: '⬛', sand: '⚛️',
        door: '🚪', decoration: '💫'
      },
      'programming': {
        player: '👨‍💻', enemy1: '🐛', enemy2: '💥', treasure: '💾',
        wall: '▪️', tree: '📁', rock: '🖥️', water: '🌐',
        floor: '⬜', path: '🟫', stone: '⬛', sand: '0️⃣',
        door: '🖥️', decoration: '✅'
      },
      'mathematics': {
        player: '🧮', enemy1: '❓', enemy2: '💔', treasure: '📐',
        wall: '▪️', tree: '📊', rock: '🔢', water: '〰️',
        floor: '⬜', path: '🟫', stone: '⬛', sand: '·',
        door: '∞', decoration: '✨'
      },
      'history': {
        player: '🏛️', enemy1: '⏳', enemy2: '📜', treasure: '👑',
        wall: '🧱', tree: '🗿', rock: '🪨', water: '🌊',
        floor: '🏺', path: '🟫', stone: '⬛', sand: '⏳',
        door: '🚪', decoration: '🌸'
      },
      'literature': {
        player: '📚', enemy1: '❓', enemy2: '💭', treasure: '💎',
        wall: '📖', tree: '✍️', rock: '📜', water: '💭',
        floor: '📄', path: '🟫', stone: '⬛', sand: '.',
        door: '🚪', decoration: '🌸'
      },
      'default': {
        player: '🧙‍♂️', enemy1: '🤯', enemy2: '😵‍💫', treasure: '🧠',
        wall: '🧱', tree: '🌳', rock: '🪨', water: '💧',
        floor: '⬜', path: '🟫', stone: '⬛', sand: '🟨',
        door: '🚪', decoration: '💡'
      }
    };

    // Find best match or use default
    const lowerTheme = theme.toLowerCase();
    for (const [key, emojis] of Object.entries(fallbacks)) {
      if (lowerTheme.includes(key)) {
        console.log(`Using fallback emojis for theme containing "${key}"`);
        return emojis;
      }
    }

    console.log('Using default fallback emojis');
    return fallbacks.default;
  }

  clearCache(): void {
    this.webpageCache.clear();
    this.themeCache.clear();
    this.emojiCache.clear();

    // Also clear GPT cache
    try {
      const allKeys = Object.keys(localStorage);
      const gptKeys = allKeys.filter(key => key.startsWith('gpt_theme_') || key.startsWith('emoji_theme_'));
      gptKeys.forEach(key => localStorage.removeItem(key));
      console.log(`Cleared ${gptKeys.length} GPT-4o-mini cached results`);
    } catch (error) {
      console.warn('Error clearing GPT cache:', error);
    }

    console.log('MCP cache cleared');
  }

  clearEmojiCache(): void {
    this.emojiCache.clear();

    // Clear emoji cache from localStorage
    try {
      const allKeys = Object.keys(localStorage);
      const emojiKeys = allKeys.filter(key => key.startsWith('emoji_theme_'));
      emojiKeys.forEach(key => localStorage.removeItem(key));
      console.log(`🧹 Cleared ${emojiKeys.length} emoji cache entries`);
    } catch (error) {
      console.warn('Error clearing emoji cache:', error);
    }

    console.log('🎨 Emoji cache cleared - next load will generate fresh emojis');
  }

  enableEmojiCacheBypass(): void {
    localStorage.setItem('bypass_emoji_cache', 'true');
    console.log('🚫 Emoji cache bypass enabled - will always generate fresh emojis');
  }

  disableEmojiCacheBypass(): void {
    localStorage.removeItem('bypass_emoji_cache');
    console.log('⚡ Emoji cache bypass disabled - will use cached emojis when available');
  }

  disconnect(): void {
    console.log('Disconnect called');
  }
}

export default MCPConnector;