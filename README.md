# Wise wizards
A simple rogue-like game developed during a hackathon


# Game Architecture Overview

## High-Level System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Educational Game                         │
├─────────────────────────────────────────────────────────────────┤
│  ┌───────────────┐  ┌──────────────┐  ┌─────────────────────┐   │
│  │ LoadingScene  │  │  GameScene   │  │   Config/Prompts    │   │
│  │               │  │              │  │                     │   │
│  │ - MCP fetch   │  │ - Player     │  │ - AI prompts        │   │
│  │ - Theme load  │  │ - Enemies    │  │ - Tile definitions  │   │
│  │ - World gen   │  │ - Treasures  │  │ - Game constants    │   │
│  │               │  │ - Wizards    │  │                     │   │
│  └───────────────┘  └──────────────┘  └─────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## Data Flow Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   MCP Server    │    │   GPT-4o-mini    │    │  Local Storage  │
│                 │    │                  │    │                 │
│ - Fetch webpage │    │ - Theme extract  │    │ - Cache results │
│ - Parse content │    │ - Question gen   │    │ - Emoji cache   │
│ - Return HTML   │    │ - Emoji select   │    │ - Theme cache   │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                       │                       │
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                      MCPConnector                               │
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │ getSummary  │  │ getTheme    │  │ generateThemeEmojis     │  │
│  │             │  │             │  │                         │  │
│  │ - Extract   │  │ - Parse     │  │ - Subject-specific      │  │
│  │   theme     │  │   theme     │  │ - Creative selection    │  │
│  │ - Learning  │  │   only      │  │ - Fallback emojis       │  │
│  │   points    │  │             │  │                         │  │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## Game Scene Component Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         GameScene                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │   World     │  │  Entities   │  │        UI/UX            │  │
│  │             │  │             │  │                         │  │
│  │ ┌─────────┐ │  │ ┌─────────┐ │  │ ┌─────────────────────┐ │  │
│  │ │ Tile    │ │  │ │ Player  │ │  │ │ Inventory System    │ │  │
│  │ │ Map     │ │  │ │ 🧑‍🔬    │ │  │ │ - Drag & Drop       │ │  │
│  │ │ 🧱🌳💧  │ │  │ │         │ │  │ │ - Learning Points   │ │  │
│  │ └─────────┘ │  │ └─────────┘ │  │ └─────────────────────┘ │  │
│  │             │  │             │  │                         │  │
│  │ ┌─────────┐ │  │ ┌─────────┐ │  │ ┌─────────────────────┐ │  │
│  │ │ Room    │ │  │ │ Enemies │ │  │ │ Wizard System       │ │  │
│  │ │ Layout  │ │  │ │ 🤯😵‍💫  │ │  │ │ - Question Gen      │ │  │
│  │ │ System  │ │  │ │         │ │  │ │ - Answer Validation │ │  │
│  │ └─────────┘ │  │ └─────────┘ │  │ │ - Special Effects   │ │  │
│  │             │  │             │  │ └─────────────────────┘ │  │
│  │ ┌─────────┐ │  │ ┌─────────┐ │  │                         │  │
│  │ │ Door/   │ │  │ │Treasure │ │  │ ┌─────────────────────┐ │  │
│  │ │ Transit │ │  │ │ 🧠💎🔬  │ │  │ │ Popup Systems       │ │  │
│  │ │ System  │ │  │ │         │ │  │ │ - Learning Points   │ │  │
│  │ └─────────┘ │  │ └─────────┘ │  │ │ - Theme Display     │ │  │
│  └─────────────┘  │             │  │ │ - Results/Effects   │ │  │
│                   │ ┌─────────┐ │  │ └─────────────────────┘ │  │
│                   │ │ Wizards │ │  │                         │  │
│                   │ │ 🧙‍♂️     │ │  │                         │  │
│                   │ │         │ │  │                         │  │
│                   │ └─────────┘ │  │                         │  │
│                   └─────────────┘  └─────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## Interaction Flow

```
┌─────────────┐
│   Start     │
│   Game      │
└─────┬───────┘
      │
      ▼
┌─────────────┐    ┌──────────────┐    ┌─────────────┐
│ Fetch Theme │───▶│ Load Emojis  │───▶│ Generate    │
│ from MCP    │    │ via GPT-4o   │    │ World Map   │
└─────────────┘    └──────────────┘    └─────┬───────┘
                                             │
                                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Game Loop                                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Player Movement ──┐                                           │
│                    │                                           │
│                    ▼                                           │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              Collision Detection                        │   │
│  └─────────┬───────────┬───────────┬───────────┬───────────┘   │
│            │           │           │           │               │
│            ▼           ▼           ▼           ▼               │
│    ┌───────────┐ ┌───────────┐ ┌──────────┐ ┌──────────┐      │
│    │  Enemy    │ │ Treasure  │ │  Wizard  │ │   Door   │      │
│    │ Contact   │ │ Collect   │ │ Interact │ │ Teleport │      │
│    └─────┬─────┘ └─────┬─────┘ └────┬─────┘ └────┬─────┘      │
│          │             │            │            │            │
│          ▼             ▼            ▼            ▼            │
│    ┌─────────┐   ┌───────────┐ ┌─────────┐ ┌─────────┐        │
│    │Respawn  │   │Add to     │ │Question │ │New Room │        │
│    │Player   │   │Inventory  │ │System   │ │Layout   │        │
│    └─────────┘   └───────────┘ └────┬────┘ └─────────┘        │
│                                     │                         │
│                                     ▼                         │
│                              ┌─────────────┐                  │
│                              │ Correct?    │                  │
│                              └──────┬──────┘                  │
│                                     │                         │
│                            ┌────────┴────────┐                │
│                            ▼                 ▼                │
│                     ┌─────────────┐   ┌─────────────┐         │
│                     │ Award Medal │   │ Try Again   │         │
│                     │ + Effects   │   │ Message     │         │
│                     │ Wizard      │   │             │         │
│                     │ Disappears  │   │             │         │
│                     └─────────────┘   └─────────────┘         │
└─────────────────────────────────────────────────────────────────┘
```

## Key Technologies

- **Phaser.js** - 2D game engine for rendering and physics
- **TypeScript** - Type-safe development
- **MCP Server** - External content fetching via HTTP API
- **OpenAI GPT-4o-mini** - AI content processing and generation
- **Local Storage** - Client-side caching for performance
- **Webpack** - Module bundling and development server

## Educational Features

1. **Dynamic Content** - Themes loaded from real web content
2. **AI-Generated Questions** - Contextual learning challenges
3. **Visual Learning** - Subject-specific emoji representations
4. **Gamification** - Medal rewards and achievement system
5. **Interactive Learning** - Drag-and-drop knowledge application
