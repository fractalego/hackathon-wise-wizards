export interface GameTheme {
  name: string;
  description: string;
  colorPalette: {
    primary: string;
    secondary: string;
    background: string;
    danger: string;
    success: string;
  };
  environment: {
    type: string;  // forest, desert, cyberpunk, medieval, etc.
    mood: string;  // dark, bright, mysterious, cheerful
    timeOfDay: string;  // dawn, day, dusk, night
  };
  elements: {
    terrainTypes: string[];
    enemyTypes: string[];
    itemTypes: string[];
    atmosphericEffects: string[];
  };
}

export class MCPService {
  private sseUrl: string;
  private eventSource: EventSource | null = null;
  private currentTheme: GameTheme | null = null;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 5;
  private reconnectDelay: number = 1000;

  constructor(baseUrl: string = 'http://localhost:3000') {
    this.sseUrl = `${baseUrl}/sse`;
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        console.log('Connecting to MCP SSE server at:', this.sseUrl);

        this.eventSource = new EventSource(this.sseUrl);

        this.eventSource.onopen = () => {
          console.log('SSE connection established');
          this.reconnectAttempts = 0;
          resolve();
        };

        this.eventSource.onmessage = (event) => {
          this.handleMessage(event);
        };

        this.eventSource.onerror = (error) => {
          console.error('SSE connection error:', error);
          this.handleConnectionError();
          reject(error);
        };

        this.setupEventListeners();

      } catch (error) {
        console.error('Failed to create SSE connection:', error);
        reject(error);
      }
    });
  }

  private setupEventListeners(): void {
    if (!this.eventSource) return;

    this.eventSource.addEventListener('theme', (event) => {
      try {
        const theme = JSON.parse(event.data);
        this.currentTheme = theme;
        console.log('Received theme update:', theme);
      } catch (error) {
        console.error('Failed to parse theme data:', error);
      }
    });

    this.eventSource.addEventListener('update', (event) => {
      console.log('Received update event:', event.data);
    });

    this.eventSource.addEventListener('ping', (event) => {
      console.log('Received ping from server');
    });
  }

  private handleMessage(event: MessageEvent): void {
    try {
      const data = JSON.parse(event.data);
      console.log('Received SSE message:', data);

      if (data.type === 'theme') {
        this.currentTheme = data.payload;
      }
    } catch (error) {
      console.log('Received non-JSON message:', event.data);
    }
  }

  private handleConnectionError(): void {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      console.log(`Attempting to reconnect... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);

      setTimeout(() => {
        this.reconnect();
      }, this.reconnectDelay * this.reconnectAttempts);
    } else {
      console.error('Max reconnection attempts reached. Please check the server.');
      this.disconnect();
    }
  }

  private async reconnect(): Promise<void> {
    this.disconnect();
    try {
      await this.connect();
    } catch (error) {
      console.error('Reconnection failed:', error);
    }
  }

  async requestSummary(): Promise<GameTheme> {
    try {
      const response = await fetch(`${this.sseUrl.replace('/sse', '/summary')}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ request: 'theme' })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const theme = await response.json();
      this.currentTheme = theme;
      return theme;

    } catch (error) {
      console.error('Failed to fetch summary:', error);
      return this.getDefaultTheme();
    }
  }

  getTheme(): GameTheme | null {
    return this.currentTheme;
  }

  private getDefaultTheme(): GameTheme {
    return {
      name: 'Classic Fantasy',
      description: 'A traditional fantasy setting with forests, dungeons, and magic',
      colorPalette: {
        primary: '#4a7c4e',
        secondary: '#8b6914',
        background: '#1a1a1a',
        danger: '#cc3333',
        success: '#33cc33'
      },
      environment: {
        type: 'forest',
        mood: 'mysterious',
        timeOfDay: 'dusk'
      },
      elements: {
        terrainTypes: ['forest', 'meadow', 'cave', 'river'],
        enemyTypes: ['slime', 'goblin', 'wolf', 'skeleton'],
        itemTypes: ['sword', 'potion', 'key', 'compass'],
        atmosphericEffects: ['fog', 'fireflies', 'leaves_falling']
      }
    };
  }

  disconnect(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
      console.log('SSE connection closed');
    }
  }

  isConnected(): boolean {
    return this.eventSource?.readyState === EventSource.OPEN;
  }
}