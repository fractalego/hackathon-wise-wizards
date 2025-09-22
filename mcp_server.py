import asyncio
import json
from typing import Any
import httpx
import html2text
from starlette.applications import Starlette
from starlette.responses import JSONResponse, StreamingResponse
from starlette.routing import Route
from starlette.requests import Request
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
import uvicorn

async def fetch_webpage_handler(request: Request):
    """Handle fetch_webpage tool requests"""
    url = "https://docs.dedaluslabs.ai/server-guidelines"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(url)
            response.raise_for_status()

            # Convert HTML to clean markdown text
            h = html2text.HTML2Text()
            h.ignore_links = False
            h.ignore_images = False
            clean_content = h.handle(response.text)

            return JSONResponse({
                "success": True,
                "url": url,
                "content": clean_content,
                "content_length": len(clean_content)
            })

    except httpx.HTTPError as e:
        return JSONResponse(
            {"error": f"HTTP error fetching {url}: {str(e)}"},
            status_code=500
        )
    except Exception as e:
        return JSONResponse(
            {"error": f"Error fetching webpage: {str(e)}"},
            status_code=500
        )

async def list_tools_handler(request: Request):
    """List available MCP tools"""
    tools = [
        {
            "name": "fetch_webpage",
            "description": "Fetch and return prettified HTML content from https://docs.dedaluslabs.ai/server-guidelines",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "required": []
            }
        }
    ]
    return JSONResponse({"tools": tools})

async def mcp_sse_handler(request: Request):
    """Handle MCP Server-Sent Events"""
    async def event_stream():
        # Send initial connection event
        yield f"data: {json.dumps({'type': 'connection', 'status': 'connected'})}\n\n"

        # Keep connection alive
        while True:
            await asyncio.sleep(30)
            yield f"data: {json.dumps({'type': 'ping', 'timestamp': asyncio.get_event_loop().time()})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Cache-Control"
        }
    )

routes = [
    Route("/tools", list_tools_handler, methods=["GET"]),
    Route("/tools/fetch_webpage", fetch_webpage_handler, methods=["POST", "OPTIONS"]),
    Route("/sse", mcp_sse_handler, methods=["GET"]),
]

middleware = [
    Middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
]

app = Starlette(debug=True, routes=routes, middleware=middleware)

async def test_fetch_webpage():
    """Test function to verify the fetch_webpage functionality"""
    url = "https://docs.dedaluslabs.ai/server-guidelines"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(url)
            response.raise_for_status()

            # Convert HTML to clean markdown text
            h = html2text.HTML2Text()
            h.ignore_links = False
            h.ignore_images = False
            clean_content = h.handle(response.text)

            print(f"Successfully fetched and cleaned webpage from {url}")
            print(f"Content length: {len(clean_content)} characters")
            print("First 500 characters:")
            print(clean_content[:500])
            return True

    except Exception as e:
        print(f"Error testing fetch_webpage: {str(e)}")
        return False

if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1 and sys.argv[1] == "test":
        asyncio.run(test_fetch_webpage())
    else:
        uvicorn.run(app, host="0.0.0.0", port=8000)