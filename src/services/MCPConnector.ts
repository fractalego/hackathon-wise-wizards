export class MCPConnector {
  private baseUrl: string;
  private sseEndpoint: string;
  private openaiApiKey: string;

  constructor(baseUrl: string = 'http://localhost:8000') {
    this.baseUrl = baseUrl;
    this.sseEndpoint = `${baseUrl}/sse`;
    this.openaiApiKey = process.env.OPENAI_TOKEN || '';
  }

  async getSummary(): Promise<string> {
    try {
      console.log('Fetching webpage content from MCP server...');

      // Step 1: Get webpage content from MCP server
      const webpageContent = await this.fetchWebpageContent();

      // Step 2: Process with GPT-4o-mini to extract theme information
      const themeInfo = await this.extractThemeInfo(webpageContent);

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
            eventSource.close();
            resolve(data.result.content[0].text);
          } else if (data.text) {
            eventSource.close();
            resolve(data.text);
          }
        } catch (parseError) {
          // If it's not JSON, treat it as plain text
          eventSource.close();
          resolve(event.data);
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

  disconnect(): void {
    console.log('Disconnect called');
  }
}

export default MCPConnector;