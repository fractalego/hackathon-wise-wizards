export class MCPConnector {
  private baseUrl: string;
  private eventSource: EventSource | null = null;

  constructor(baseUrl: string = 'http://localhost:8080') {
    this.baseUrl = baseUrl;
  }

  connect(): void {
    try {
      const sseUrl = `${this.baseUrl}/sse`;
      console.log('Connecting to MCP SSE server at:', sseUrl);

      this.eventSource = new EventSource(sseUrl);

      this.eventSource.onopen = () => {
        console.log('MCP SSE connection established');
      };

      this.eventSource.onmessage = (event) => {
        console.log('MCP SSE message:', event.data);
      };

      this.eventSource.onerror = (error) => {
        console.error('MCP SSE connection error:', error);
      };
    } catch (error) {
      console.error('Failed to connect to MCP SSE server:', error);
    }
  }

  async getSummary(): Promise<string> {
    try {
      const response = await fetch(`${this.baseUrl}/summary`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const summaryText = await response.text();
      console.log('Retrieved summary from MCP server:', summaryText);
      return summaryText;

    } catch (error) {
      console.error('Failed to fetch summary from MCP server:', error);
      throw error;
    }
  }

  disconnect(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
      console.log('MCP SSE connection closed');
    }
  }
}

export default MCPConnector;