export class MCPConnector {
  private baseUrl: string;
  private sseEndpoint: string;
  private openaiApiKey: string;
  private webpageCache: Map<string, string> = new Map();
  private themeCache: Map<string, string> = new Map();

  constructor(baseUrl: string = 'http://localhost:8000') {
    this.baseUrl = baseUrl;
    this.sseEndpoint = `${baseUrl}/sse`;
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

    return new Promise((resolve, reject) => {
      console.log('Creating SSE connection to MCP server...');
      const eventSource = new EventSource(this.sseEndpoint);

      let messageReceived = false;
      const timeout = setTimeout(() => {
        if (!messageReceived) {
          eventSource.close();
          reject(new Error('Timeout waiting for MCP response'));
        }
      }, 10000);

      eventSource.onopen = () => {
        console.log('SSE connection opened, sending fetch_webpage tool call...');

        // Send the fetch_webpage tool call request
        const request = {
          jsonrpc: '2.0',
          method: 'tools/call',
          params: {
            name: 'fetch_webpage',
            arguments: {}
          },
          id: Date.now()
        };

        fetch(this.baseUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(request)
        }).catch(error => {
          console.log('POST request failed:', error);
        });
      };

      eventSource.onmessage = (event) => {
        console.log('Received SSE message from fetch_webpage');
        messageReceived = true;
        clearTimeout(timeout);

        try {
          const data = JSON.parse(event.data);

          if (data.result && data.result.content) {
            const content = data.result.content[0].text;
            // Cache the webpage content
            this.webpageCache.set(cacheKey, content);
            console.log('Webpage content cached for future use');
            eventSource.close();
            resolve(content);
          } else if (data.text) {
            // Cache the webpage content
            this.webpageCache.set(cacheKey, data.text);
            console.log('Webpage content cached for future use');
            eventSource.close();
            resolve(data.text);
          }
        } catch (parseError) {
          // If it's not JSON, treat it as plain text
          const content = event.data;
          // Cache the webpage content
          this.webpageCache.set(cacheKey, content);
          console.log('Webpage content cached for future use');
          eventSource.close();
          resolve(content);
        }
      };

      eventSource.onerror = (error) => {
        clearTimeout(timeout);
        eventSource.close();
        reject(new Error('Failed to fetch webpage content from MCP server'));
      };
    });
  }

  private async extractThemeInfo(webpageContent: string): Promise<string> {
    try {
      console.log('Extracting theme info with GPT-4o-mini...');

      const prompt = `Analyze the following webpage content and extract exactly these three elements:

THEME: [A single word or short phrase describing the main theme/topic]
SUMMARY: [2-3 sentences summarizing the key content]
MOST_RELEVANT_LEARNING_POINTS: [3-5 key learning points separated by commas]

Webpage content:
${webpageContent.substring(0, 3000)}

Format your response exactly as shown above with those labels.`;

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

  clearCache(): void {
    this.webpageCache.clear();
    this.themeCache.clear();
    console.log('MCP cache cleared');
  }

  disconnect(): void {
    console.log('Disconnect called');
  }
}

export default MCPConnector;