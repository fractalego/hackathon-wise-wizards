import Phaser from 'phaser';
import { Area, Player, Enemy, Position } from '../models/GameModels';
import CollisionService from '../services/CollisionService';
import MCPConnector from '../services/MCPConnector';
import ImageGenerationService, { GeneratedImages } from '../services/ImageGenerationService';
import { TILE_TYPES, getTileBySymbol, RoomLayout, WorldLayout, DoorConnection } from '../config/tiles';
import { WIZARD_PROMPTS } from '../config/prompts';
import SpeechService from '../services/SpeechService';

export default class GameScene extends Phaser.Scene {
  private currentArea: Area | null = null;
  private player: Phaser.GameObjects.Text | null = null;
  private playerData: Player | null = null;
  private lastSafePosition: Position | null = null;
  private enemies: Map<string, Phaser.GameObjects.Text> = new Map();
  private enemyData: Map<string, { sprite: Phaser.GameObjects.Text; type: number; startX: number; startY: number; phase: number }> = new Map();
  private treasures: Map<string, Phaser.GameObjects.Text> = new Map();
  private wizards: Map<string, Phaser.GameObjects.Text> = new Map();
  private wizardQuestions: Map<string, { question: string; correctAnswer: string; explanation: string }> = new Map();
  private usedLearningPoints: Set<string> = new Set();
  private globalWizardQuestions: Map<string, { question: string; correctAnswer: string; explanation: string }> = new Map();
  private inventoryItems: Phaser.GameObjects.Text[] = [];
  private inventoryContainer: Phaser.GameObjects.Container | null = null;
  private inventoryVisible: boolean = false;
  private learningPopup: Phaser.GameObjects.Container | null = null;
  private wizardPopup: Phaser.GameObjects.Container | null = null;
  private currentWizardId: string | null = null;
  private wizardDropZone: Phaser.GameObjects.Zone | null = null;
  private currentWizardData: { question: string; correctAnswer: string; explanation: string } | null = null;
  private wizardDebugGraphics: Phaser.GameObjects.GameObject[] = [];
  private collisionService: CollisionService;
  private mcpConnector: MCPConnector;
  private imageGenerator: ImageGenerationService;
  private speechService: SpeechService;
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private backgroundImage: Phaser.GameObjects.Image | null = null;
  private summaryPopup: Phaser.GameObjects.Container | null = null;
  private generatedImages: GeneratedImages | null = null;
  private mcpSummary: string = '';
  private initData: { generatedImages: GeneratedImages | null; mcpSummary: string } | null = null;
  private worldLayout: WorldLayout | null = null;
  private currentRoomId: string = '';
  private roomLayout: RoomLayout | null = null;
  private tileMap: Phaser.GameObjects.Group | null = null;
  private themeEmojis: any = null;

  constructor() {
    super({ key: 'GameScene' });
    this.collisionService = new CollisionService();
    this.mcpConnector = new MCPConnector();
    this.imageGenerator = new ImageGenerationService();
    this.speechService = new SpeechService();
  }

  init(data: { generatedImages: GeneratedImages | null; mcpSummary: string }): void {
    console.log('GameScene received data:', data);
    this.initData = data;
    this.generatedImages = data.generatedImages;
    this.mcpSummary = data.mcpSummary;
    console.log('GameScene generatedImages set to:', this.generatedImages);

    if (this.generatedImages) {
      console.log('World layout in GameScene:', this.generatedImages.worldLayout);
      console.log('Player sprite URL in GameScene:', this.generatedImages.playerSprite);
      console.log('Enemy sprites count:', this.generatedImages.enemySprites.length);
      console.log('Treasure sprites count:', this.generatedImages.treasureSprites.length);
      console.log('Tiles count:', this.generatedImages.tiles ? Object.keys(this.generatedImages.tiles).length : 0);

      this.worldLayout = this.generatedImages.worldLayout || null;
      if (this.worldLayout) {
        this.currentRoomId = this.worldLayout.startingRoomId;
        this.roomLayout = this.worldLayout.rooms.find(room => room.id === this.currentRoomId) || null;
      }
    }
  }

  preload(): void {
    // Configure Phaser to handle cross-origin images
    this.load.crossOrigin = 'anonymous';

    this.loadMockAssets();
    this.loadGeneratedAssets();
  }

  private loadMockAssets(): void {
    const mockArea: Area = {
      id: 'forest_entrance',
      name: 'Forest Entrance',
      backgroundUrl: 'https://via.placeholder.com/800x600/228b22/ffffff?text=Forest',
      collisionMapUrl: 'https://via.placeholder.com/400x300/ffffff/000000?text=Collision',
      width: 800,
      height: 600,
      exits: [{
        id: 'to_village',
        position: { x: 50, y: 300 },
        size: { width: 40, height: 60 },
        targetAreaId: 'village',
        targetSpawnId: 'from_forest'
      }],
      spawnPoints: [{
        id: 'start',
        position: { x: 400, y: 500 },
        type: 'player'
      }, {
        id: 'enemy1',
        position: { x: 200, y: 200 },
        type: 'enemy',
        entityId: 'slime'
      }],
      interactables: [{
        id: 'chest1',
        position: { x: 600, y: 400 },
        hitbox: { width: 32, height: 32 },
        type: 'chest',
        contents: ['sword', 'potion']
      }]
    };

    this.currentArea = mockArea;

    // Load default fallback assets
    this.load.image('background', mockArea.backgroundUrl);
    this.load.image('collision', mockArea.collisionMapUrl);
    this.load.image('player', 'https://via.placeholder.com/32x32/0000ff/ffffff?text=P');
    this.load.image('enemy', 'https://via.placeholder.com/32x32/ff0000/ffffff?text=E');
    this.load.image('chest', 'https://via.placeholder.com/32x32/ffff00/ffffff?text=C');
  }

  private loadGeneratedAssets(): void {
    if (!this.generatedImages) return;

    // Add error handlers for failed image loads
    this.load.on('loaderror', (file: any) => {
      console.error(`Failed to load image: ${file.key}`, file.src);
      console.error('Error type:', file.error);
    });

    this.load.on('filecomplete', (key: string, type: string, data: any) => {
      console.log(`Successfully loaded: ${key} (${type})`);
    });

    // Load tile sprites
    if (this.generatedImages.tiles) {
      Object.entries(this.generatedImages.tiles).forEach(([tileId, url]) => {
        try {
          this.load.image(`tile_${tileId}`, url);
        } catch (error) {
          console.error(`Failed to load tile ${tileId}:`, error);
        }
      });
    }

    // Load player sprite
    if (this.generatedImages.playerSprite) {
      try {
        this.load.image('ai_player', this.generatedImages.playerSprite);
      } catch (error) {
        console.error('Failed to load AI player sprite:', error);
      }
    }

    // Load enemy sprites
    this.generatedImages.enemySprites.forEach((url, index) => {
      try {
        this.load.image(`ai_enemy_${index}`, url);
      } catch (error) {
        console.error(`Failed to load AI enemy sprite ${index}:`, error);
      }
    });

    // Load treasure sprites
    this.generatedImages.treasureSprites.forEach((url, index) => {
      try {
        this.load.image(`ai_treasure_${index}`, url);
      } catch (error) {
        console.error(`Failed to load AI treasure sprite ${index}:`, error);
      }
    });
  }

  private async loadThemeEmojis(): Promise<void> {
    try {
      // Extract theme from MCP summary
      let theme = 'Classical Physics';
      if (this.mcpSummary) {
        const themeMatch = this.mcpSummary.match(/THEME:\s*(.+?)(?:\n|$)/i);
        if (themeMatch && themeMatch[1]) {
          theme = themeMatch[1].trim();
        }
      }

      console.log('Loading emojis for theme:', theme);
      this.themeEmojis = await this.mcpConnector.generateThemeEmojis(theme);
      console.log('Theme emojis loaded:', this.themeEmojis);
    } catch (error) {
      console.error('Failed to load theme emojis:', error);
      // Use fallback emojis
      this.themeEmojis = {
        player: '🧙‍♂️', enemy1: '👹', enemy2: '🐉', treasure: '💰',
        wall: '🧱', floor: '⬜', door: '🚪', tree: '🌳', rock: '🪨', water: '💧', flower: '🌸', sand: '🟨'
      };
    }
  }

  private renderEmojiTileMap(): void {
    if (!this.roomLayout || !this.themeEmojis) return;

    this.tileMap = this.add.group();

    // Emoji mapping for tile types - very specific walkable surfaces
    const emojiMap: { [key: string]: string } = {
      // Barriers/Obstacles (non-walkable)
      '#': this.themeEmojis.wall || '🧱',        // Wall - solid barriers
      'T': this.themeEmojis.tree || '🌳',        // Tree - large obstacles
      'R': this.themeEmojis.rock || '🪨',        // Rock - solid obstacles
      'W': this.themeEmojis.water || '💧',       // Water - liquid barriers

      // Walkable Surfaces (actual floor/ground types only)
      '.': this.themeEmojis.floor || '⬜',       // Basic Floor - primary concrete/tile surface
      '+': this.themeEmojis.path || '🟫',        // Path - walkable corridor/trail
      '=': this.themeEmojis.stone || '⬛',       // Stone Floor - hard stone/metal surface
      's': this.themeEmojis.sand || '🟨',        // Sand - dirt/sand/grass surface

      // Functional Elements
      'D': this.themeEmojis.door || '🚪',        // Door - transitions
      'F': this.themeEmojis.decoration || '✨',  // Decorative - small non-blocking elements
    };

    for (let row = 0; row < this.roomLayout.height; row++) {
      for (let col = 0; col < this.roomLayout.width; col++) {
        const tileSymbol = this.roomLayout.tiles[row]?.[col];
        if (!tileSymbol) continue;

        const emoji = emojiMap[tileSymbol];
        if (!emoji) continue;

        const x = col * 32 + 16; // Center in tile
        const y = row * 32 + 16;

        const tileText = this.add.text(x, y, emoji, {
          fontSize: '24px'
        }).setOrigin(0.5, 0.5)
          .setDepth(1);  // Tiles are at depth 1, player is at depth 100

        // Set floor tiles to 20% transparency
        if (tileSymbol === '.') {
          tileText.setAlpha(0.2);
        }

        this.tileMap.add(tileText);
      }
    }

    console.log(`Rendered emoji tile map: ${this.roomLayout.width}x${this.roomLayout.height} tiles`);
  }

  private renderTileMap(): void {
    // Legacy method - now just calls emoji version
    this.renderEmojiTileMap();
  }

  private setupTileBasedCollision(): void {
    if (!this.roomLayout) return;

    // Create a simple collision map based on tile walkability
    const walkableMap: boolean[][] = [];

    for (let row = 0; row < this.roomLayout.height; row++) {
      walkableMap[row] = [];
      for (let col = 0; col < this.roomLayout.width; col++) {
        const tileSymbol = this.roomLayout.tiles[row]?.[col];
        const tileType = getTileBySymbol(tileSymbol || '.');
        walkableMap[row][col] = tileType?.walkable ?? true;
      }
    }

    // Set up collision service with tile-based walkability
    this.collisionService.setTileBasedCollision(walkableMap, 32);
    console.log('Set up tile-based collision system');
  }

  async create(): Promise<void> {
    if (!this.currentArea) return;

    // Get theme-based emojis first
    await this.loadThemeEmojis();

    // Render tile map using emojis
    if (this.roomLayout) {
      this.renderEmojiTileMap();
      this.setupTileBasedCollision();
    } else {
      // Fallback to background image (if needed)
      const backgroundKey = (this.generatedImages?.mapBackground) ? 'ai_background' : 'background';
      this.backgroundImage = this.add.image(0, 0, backgroundKey).setOrigin(0, 0);

      await this.collisionService.loadCollisionMap(
        this.currentArea.collisionMapUrl,
        this.currentArea.width,
        this.currentArea.height
      ).catch(() => {
        console.log('Using default walkable area (no collision map loaded)');
      });
    }

    this.setupPlayer();
    this.setupEnemies();
    this.setupTreasures();
    this.setupWizards();
    this.setupInteractables();

    this.cursors = this.input.keyboard!.createCursorKeys();

    // Enable drag and drop globally
    this.input.setDefaultCursor('default');
    console.log('Drag and drop enabled globally');

    // Set up inventory toggle key
    const iKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.I);
    iKey.on('down', () => {
      this.toggleInventory();
    });

    // Set up ESC key to close popups
    const escKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    escKey.on('down', () => {
      this.handleEscapeKey();
    });

    // Expose emoji debugging functions to console
    (window as any).clearEmojiCache = () => {
      this.mcpConnector.clearEmojiCache();
      console.log('🔄 Reload the page to see new emojis');
    };
    (window as any).enableEmojiCacheBypass = () => {
      this.mcpConnector.enableEmojiCacheBypass();
      console.log('🔄 Reload the page to generate fresh emojis');
    };
    (window as any).disableEmojiCacheBypass = () => {
      this.mcpConnector.disableEmojiCacheBypass();
    };
    (window as any).debugCurrentTheme = () => {
      console.log('Current theme emojis:', this.themeEmojis);
      console.log('MCP Summary:', this.mcpSummary);
    };

    // Expose sound effect testing functions to console
    (window as any).testEnemyHitSound = () => {
      this.speechService.playEnemyHitSound();
      console.log('🔊 Playing enemy hit sound effect');
    };
    (window as any).testTreasureFoundSound = () => {
      this.speechService.playTreasureFoundSound();
      console.log('🔊 Playing treasure found sound effect');
    };
    (window as any).testWizardSpeech = (text: string = 'Welcome to the magical realm!') => {
      this.speechService.speakWizardText(text);
      console.log('🎙️ Testing wizard speech:', text);
    };
    (window as any).forceEmojiVariation = () => {
      localStorage.setItem('force_emoji_variation', 'true');
      console.log('🎲 Emoji variation forced - reload to see different emojis each time');
    };
    (window as any).disableEmojiVariation = () => {
      localStorage.removeItem('force_emoji_variation');
      console.log('🔒 Emoji variation disabled - back to theme-based consistency');
    };
    (window as any).toggleSpeech = () => {
      const isEnabled = this.speechService.toggleSpeech();
      console.log(`🔊 Speech ${isEnabled ? 'enabled' : 'disabled'}`);
    };
    (window as any).stopSpeech = () => {
      this.speechService.stopSpeaking();
      console.log('🔇 Speech stopped');
    };

    console.log('🎨 Emoji debugging functions available:');
    console.log('   clearEmojiCache() - Clear cached emojis');
    console.log('   enableEmojiCacheBypass() - Always generate fresh');
    console.log('   disableEmojiCacheBypass() - Use cache when available');
    console.log('   forceEmojiVariation() - Force different emojis each reload');
    console.log('   disableEmojiVariation() - Consistent theme-based emojis');
    console.log('   debugCurrentTheme() - Show current theme data');
    console.log('🎙️ Speech controls available:');
    console.log('   toggleSpeech() - Enable/disable speech');
    console.log('   stopSpeech() - Stop current speech');

    // Initialize inventory container (hidden by default)
    this.setupInventoryContainer();

    // Update camera bounds based on room layout or current area
    const mapWidth = this.roomLayout ? this.roomLayout.width * 32 : this.currentArea.width;
    const mapHeight = this.roomLayout ? this.roomLayout.height * 32 : this.currentArea.height;

    this.cameras.main.setBounds(0, 0, mapWidth, mapHeight);
    this.cameras.main.startFollow(this.player!);

    this.add.text(10, 10, 'Arrow keys to move', {
      fontSize: '14px',
      color: '#ffffff'
    }).setScrollFactor(0);

    this.showTileLegendFirst();
  }

  private setupPlayer(): void {
    if (!this.currentArea) return;

    // Find a suitable spawn position
    let spawnPosition: Position;

    if (this.roomLayout && this.roomLayout.spawnPoints) {
      // For tile-based maps, use GPT-4o generated spawn points
      const playerSpawn = this.roomLayout.spawnPoints.find(sp => sp.type === 'player');
      spawnPosition = playerSpawn ? { x: playerSpawn.x, y: playerSpawn.y } : this.findWalkableSpawnPosition();
    } else if (this.roomLayout) {
      // Fallback for older room layouts without spawn points
      spawnPosition = this.findWalkableSpawnPosition();
    } else {
      // For traditional maps, use the defined spawn point
      const spawnPoint = this.currentArea.spawnPoints.find(sp => sp.type === 'player');
      spawnPosition = spawnPoint?.position || { x: 100, y: 100 };
    }

    this.playerData = {
      id: 'player',
      name: 'Hero',
      position: spawnPosition,
      spriteUrl: '',
      health: 100,
      maxHealth: 100,
      stamina: 100,
      maxStamina: 100,
      speed: 160,
      hitboxRadius: 8,
      state: 'idle',
      facing: 'down',
      inventory: [],
      abilities: []
    };

    console.log('Setting up player with emoji');
    console.log('Player spawn position:', spawnPosition);
    console.log('Room layout size:', this.roomLayout ? `${this.roomLayout.width}x${this.roomLayout.height}` : 'none');

    // Test if spawn position is walkable
    if (this.roomLayout) {
      const tileX = Math.floor(spawnPosition.x / 32);
      const tileY = Math.floor(spawnPosition.y / 32);
      const tileSymbol = this.roomLayout.tiles[tileY]?.[tileX];
      const tileType = getTileBySymbol(tileSymbol || '.');
      console.log(`Spawn tile at (${tileX}, ${tileY}): symbol="${tileSymbol}", type="${tileType?.name}", walkable=${tileType?.walkable}`);
    }

    // Use emoji for player
    const playerEmoji = this.themeEmojis?.player || '🧙‍♂️';
    this.player = this.add.text(
      spawnPosition.x,
      spawnPosition.y,
      playerEmoji,
      { fontSize: '24px' }
    ).setOrigin(0.5, 0.5);

    // Set player depth to ensure it's above tiles
    this.player.setDepth(100);

    // Save initial spawn position
    this.lastSafePosition = { ...spawnPosition };

    console.log('Player sprite created:', this.player);
    console.log('Player position after creation:', this.player.x, this.player.y);
    console.log('Initial safe position saved:', this.lastSafePosition);

    console.log('Player emoji created:', playerEmoji);
  }

  private findWalkableSpawnPosition(): Position {
    if (!this.roomLayout) {
      return { x: 100, y: 100 };
    }

    console.log('Finding random walkable spawn position...');

    // Collect all walkable tile positions
    const walkablePositions: Position[] = [];

    for (let row = 1; row < this.roomLayout.height - 1; row++) {
      for (let col = 1; col < this.roomLayout.width - 1; col++) {
        const tileSymbol = this.roomLayout.tiles[row]?.[col];
        const tileType = getTileBySymbol(tileSymbol || '.');

        if (tileType?.walkable) {
          const pos = {
            x: col * 32 + 16,
            y: row * 32 + 16
          };

          walkablePositions.push(pos);
        }
      }
    }

    console.log(`Found ${walkablePositions.length} walkable positions`);

    if (walkablePositions.length > 0) {
      // Pick a random walkable position
      const randomIndex = Math.floor(Math.random() * walkablePositions.length);
      const selectedPos = walkablePositions[randomIndex];
      console.log(`Selected random spawn position: (${selectedPos.x}, ${selectedPos.y}) at tile (${Math.floor(selectedPos.x/32)}, ${Math.floor(selectedPos.y/32)})`);
      return selectedPos;
    }

    // Fallback if no walkable positions found
    console.warn('No walkable positions found, using fallback');
    return { x: 64, y: 64 };
  }

  private isPositionSafeForSpawn(position: Position): boolean {
    // Check if position is safe for spawning (walkable with small radius)
    try {
      return this.collisionService.isWalkable(position.x, position.y, 8);
    } catch (error) {
      console.warn('Error checking spawn position safety:', error);
      return true; // Assume safe if check fails
    }
  }

  private setupEnemies(): void {
    let enemySpawnPoints: any[] = [];

    console.log('Setting up enemies...');
    console.log('Room layout exists:', !!this.roomLayout);
    console.log('Room layout spawn points:', this.roomLayout?.spawnPoints);

    if (this.roomLayout && this.roomLayout.spawnPoints) {
      // Use room layout enemy spawn points
      enemySpawnPoints = this.roomLayout.spawnPoints
        .filter(sp => sp.type === 'enemy')
        .map((sp, index) => ({
          id: `enemy_${index}`,
          position: { x: sp.x, y: sp.y },
          type: 'enemy'
        }));
      console.log(`Found ${enemySpawnPoints.length} enemy spawn points from room layout`);
    } else if (this.currentArea) {
      // Fallback to traditional spawn points
      enemySpawnPoints = this.currentArea.spawnPoints.filter(sp => sp.type === 'enemy');
      console.log(`Found ${enemySpawnPoints.length} enemy spawn points from current area`);
    }

    enemySpawnPoints.forEach((spawnPoint, index) => {
      // Determine enemy type - cycle through available types
      const enemyTypeIndex = index % 2; // We have 2 enemy emojis
      const enemyEmoji = enemyTypeIndex === 0
        ? (this.themeEmojis?.enemy1 || '👹')
        : (this.themeEmojis?.enemy2 || '🐉');

      console.log(`Setting up enemy ${index} with type ${enemyTypeIndex} and emoji:`, enemyEmoji);
      console.log(`Enemy spawn position:`, spawnPoint.position);

      const enemy = this.add.text(
        spawnPoint.position.x,
        spawnPoint.position.y,
        enemyEmoji,
        { fontSize: '24px' }
      ).setOrigin(0.5, 0.5);

      // Set enemy depth to appear above tiles but below player
      enemy.setDepth(50); // Tiles are at 1, enemies at 50, player at 100

      console.log(`Enemy ${index} emoji created:`, enemyEmoji);

      // Store enemy data with movement type and starting position
      this.enemyData.set(spawnPoint.id, {
        sprite: enemy,
        type: enemyTypeIndex, // 0 = vertical, 1 = horizontal, 2+ = circular
        startX: spawnPoint.position.x,
        startY: spawnPoint.position.y,
        phase: Math.random() * Math.PI * 2 // Random starting phase for variety
      });

      this.enemies.set(spawnPoint.id, enemy);
      console.log(`Enemy ${index} created at (${spawnPoint.position.x}, ${spawnPoint.position.y}) with movement type ${enemyTypeIndex}`);
    });
  }

  private setupTreasures(): void {
    if (!this.roomLayout) return;

    // Clear existing treasures
    this.treasures.forEach(treasure => treasure.destroy());
    this.treasures.clear();

    // Find walkable floor tiles to place treasures randomly
    const floorTiles: Position[] = [];

    for (let row = 1; row < this.roomLayout.height - 1; row++) {
      for (let col = 1; col < this.roomLayout.width - 1; col++) {
        const tileSymbol = this.roomLayout.tiles[row]?.[col];
        // Place treasures on walkable floor tiles (., +, =, s)
        if (tileSymbol === '.' || tileSymbol === '+' || tileSymbol === '=' || tileSymbol === 's') {
          floorTiles.push({
            x: col * 32 + 16,
            y: row * 32 + 16
          });
        }
      }
    }

    // Place 2-4 treasure chests randomly
    const numTreasures = 2 + Math.floor(Math.random() * 3);
    const shuffledTiles = [...floorTiles].sort(() => Math.random() - 0.5);

    for (let i = 0; i < Math.min(numTreasures, shuffledTiles.length); i++) {
      const position = shuffledTiles[i];
      const treasureEmoji = this.themeEmojis?.treasure || '💰';

      const treasureSprite = this.add.text(
        position.x,
        position.y,
        treasureEmoji,
        { fontSize: '24px' }
      ).setOrigin(0.5, 0.5);

      // Set depth above tiles but below player
      treasureSprite.setDepth(25);

      // Add glow animation - alpha pulsing up and down
      this.tweens.add({
        targets: treasureSprite,
        alpha: { from: 0.7, to: 2.0 },
        duration: 1000,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1
      });

      this.treasures.set(`treasure_${i}`, treasureSprite);
      console.log(`Treasure ${i} placed at (${position.x}, ${position.y})`);
    }

    console.log(`Placed ${this.treasures.size} treasure chests in room`);
  }

  private async setupWizards(): Promise<void> {
    if (!this.roomLayout) return;

    // Clear existing wizards
    this.wizards.forEach(wizard => wizard.destroy());
    this.wizards.clear();
    this.wizardQuestions.clear();

    // Find a suitable location for the wizard (walkable floor tile)
    const floorTiles: Position[] = [];

    for (let row = 1; row < this.roomLayout.height - 1; row++) {
      for (let col = 1; col < this.roomLayout.width - 1; col++) {
        const tileSymbol = this.roomLayout.tiles[row]?.[col];
        // Place wizard on walkable floor tiles
        if (tileSymbol === '.' || tileSymbol === '+' || tileSymbol === '=' || tileSymbol === 's') {
          floorTiles.push({
            x: col * 32 + 16,
            y: row * 32 + 16
          });
        }
      }
    }

    if (floorTiles.length === 0) {
      console.log('No suitable locations for wizard in this room');
      return;
    }

    // Place one wizard per room
    const shuffledTiles = [...floorTiles].sort(() => Math.random() - 0.5);
    const wizardPosition = shuffledTiles[0];
    const wizardId = `wizard_${this.currentRoomId}`;

    // Create wizard sprite using text emoji instead of image
    const wizardSprite = this.add.text(
      wizardPosition.x,
      wizardPosition.y,
      '🧙‍♂️',
      {
        fontSize: '32px'
      }
    ).setOrigin(0.5, 0.5);

    // Set wizard appearance
    wizardSprite.setDepth(75); // Between enemies and player

    // Add a magical glow effect
    this.tweens.add({
      targets: wizardSprite,
      alpha: { from: 0.8, to: 1.2 },
      duration: 2000,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1
    });

    this.wizards.set(wizardId, wizardSprite);

    // Generate question for this wizard
    await this.generateWizardQuestion(wizardId);

    console.log(`Wizard placed at (${wizardPosition.x}, ${wizardPosition.y}) in room ${this.currentRoomId}`);
  }

  private setupInteractables(): void {
    if (!this.currentArea) return;

    this.currentArea.interactables.forEach((interactable, index) => {
      if (interactable.type === 'chest') {
        const treasureEmoji = this.themeEmojis?.treasure || '💰';
        const treasureSprite = this.add.text(
          interactable.position.x,
          interactable.position.y,
          treasureEmoji,
          { fontSize: '24px' }
        ).setOrigin(0.5, 0.5);
      }
    });
  }

  update(time: number, delta: number): void {
    if (!this.player || !this.cursors || !this.playerData) return;

    const speed = this.playerData.speed;
    let velocityX = 0;
    let velocityY = 0;

    if (this.cursors.left.isDown) {
      velocityX = -speed;
      this.playerData.facing = 'left';
    } else if (this.cursors.right.isDown) {
      velocityX = speed;
      this.playerData.facing = 'right';
    }

    if (this.cursors.up.isDown) {
      velocityY = -speed;
      this.playerData.facing = 'up';
    } else if (this.cursors.down.isDown) {
      velocityY = speed;
      this.playerData.facing = 'down';
    }

    if (velocityX !== 0 && velocityY !== 0) {
      velocityX *= 0.707;
      velocityY *= 0.707;
    }

    if (velocityX !== 0 || velocityY !== 0) {
      const newX = this.player.x + velocityX * (delta / 1000);
      const newY = this.player.y + velocityY * (delta / 1000);

      // Debug: Check if current position is walkable
      const currentWalkable = this.collisionService.isWalkable(this.player.x, this.player.y, this.playerData.hitboxRadius);
      const targetWalkable = this.collisionService.isWalkable(newX, newY, this.playerData.hitboxRadius);

      if (!currentWalkable) {
        console.warn(`Player stuck at (${Math.round(this.player.x)}, ${Math.round(this.player.y)}) - current position not walkable!`);
      }

      const validPosition = this.collisionService.getValidPosition(
        { x: this.player.x, y: this.player.y },
        { x: newX, y: newY },
        this.playerData.hitboxRadius
      );

      // Debug log if movement is blocked
      if ((Math.abs(validPosition.x - newX) > 1 || Math.abs(validPosition.y - newY) > 1) && (velocityX !== 0 || velocityY !== 0)) {
        console.log(`Movement blocked: wanted (${Math.round(newX)}, ${Math.round(newY)}), got (${Math.round(validPosition.x)}, ${Math.round(validPosition.y)})`);
        console.log(`Target walkable: ${targetWalkable}`);
      }

      this.player.x = validPosition.x;
      this.player.y = validPosition.y;
      this.playerData.position = validPosition;
      this.playerData.state = 'walking';

      // Check for door collisions
      this.checkDoorCollisions();

      // Check for enemy collisions
      this.checkEnemyCollisions();

      // Check for treasure collisions
      this.checkTreasureCollisions();

      // Check for wizard collisions
      this.checkWizardCollisions();
    } else {
      this.playerData.state = 'idle';
    }

    this.updateEnemies(delta);
  }

  private checkEnemyCollisions(): void {
    if (!this.player || !this.playerData) return;

    const playerX = this.player.x;
    const playerY = this.player.y;
    const collisionDistance = 24; // Distance at which collision occurs

    // Check collision with each enemy using the new enemyData structure
    this.enemyData.forEach((enemyInfo, enemyId) => {
      const enemy = enemyInfo.sprite;
      const distance = Math.sqrt(
        Math.pow(enemy.x - playerX, 2) +
        Math.pow(enemy.y - playerY, 2)
      );

      if (distance < collisionDistance) {
        console.log(`Player collided with enemy ${enemyId} (type ${enemyInfo.type})! Respawning...`);

        // Play enemy hit sound effect
        this.speechService.playEnemyHitSound();

        this.respawnPlayer();
      }
    });
  }

  private checkTreasureCollisions(): void {
    if (!this.player || !this.playerData) return;

    const playerX = this.player.x;
    const playerY = this.player.y;
    const collisionDistance = 30; // Distance at which treasure collection occurs

    // Check collision with each treasure
    this.treasures.forEach((treasure, treasureId) => {
      const distance = Math.sqrt(
        Math.pow(treasure.x - playerX, 2) +
        Math.pow(treasure.y - playerY, 2)
      );

      if (distance < collisionDistance) {
        console.log(`Player collected treasure ${treasureId}!`);
        this.collectTreasure(treasureId, treasure);
      }
    });
  }

  private checkWizardCollisions(): void {
    if (!this.player || !this.playerData) return;

    const playerX = this.player.x;
    const playerY = this.player.y;
    const collisionDistance = 35; // Distance at which wizard interaction occurs

    // Check collision with each wizard
    this.wizards.forEach((wizard, wizardId) => {
      const distance = Math.sqrt(
        Math.pow(wizard.x - playerX, 2) +
        Math.pow(wizard.y - playerY, 2)
      );

      if (distance < collisionDistance && !this.wizardPopup) {
        console.log(`Player approached wizard ${wizardId}!`);
        this.interactWithWizard(wizardId);
      }
    });
  }

  private async collectTreasure(treasureId: string, treasureSprite: Phaser.GameObjects.Text): Promise<void> {
    // Play treasure found sound effect
    this.speechService.playTreasureFoundSound();

    // Remove treasure from map
    this.treasures.delete(treasureId);
    treasureSprite.destroy();

    // Extract learning points from MCP summary
    const learningPoints = this.extractLearningPoints();

    // Show learning points popup
    this.showLearningPointsPopup(learningPoints);

    // Show brief collection effect
    const collectText = this.add.text(treasureSprite.x, treasureSprite.y - 30, 'Treasure Found!', {
      fontSize: '16px',
      color: '#ffdf00',
      backgroundColor: '#000000',
      padding: { x: 10, y: 5 }
    }).setOrigin(0.5)
      .setDepth(150);

    // Animate collection text
    this.tweens.add({
      targets: collectText,
      y: collectText.y - 50,
      alpha: 0,
      duration: 1500,
      onComplete: () => collectText.destroy()
    });
  }

  private extractLearningPoints(): string {
    // Get learning points from MCP summary
    console.log('Current mcpSummary:', this.mcpSummary);

    if (this.mcpSummary) {
      const learningMatch = this.mcpSummary.match(/MOST_RELEVANT_LEARNING_POINTS:\s*(.+?)(?:\n|$)/i);
      console.log('Learning match result:', learningMatch);

      if (learningMatch && learningMatch[1]) {
        const points = learningMatch[1].trim();
        console.log('Extracted points:', points);

        // Split by comma and take a random learning point
        const pointsArray = points.split(',').map(p => p.trim());
        const randomPoint = pointsArray[Math.floor(Math.random() * pointsArray.length)];
        console.log('Selected random point:', randomPoint);
        return randomPoint;
      }
    }

    // Fallback learning points
    const fallbackPoints = [
      'Newton\'s First Law',
      'Conservation of Energy',
      'Gravitational Force',
      'Momentum Transfer',
      'Kinetic Energy'
    ];
    return fallbackPoints[Math.floor(Math.random() * fallbackPoints.length)];
  }

  private showLearningPointsPopup(learningPoint: string): void {
    // Close any existing learning popup
    if (this.learningPopup) {
      this.learningPopup.destroy();
    }

    const popupWidth = 400;
    const popupHeight = 200;
    const popupX = 400; // Center of screen
    const popupY = 300;

    this.learningPopup = this.add.container(popupX, popupY);
    this.learningPopup.setScrollFactor(0);
    this.learningPopup.setDepth(2000); // Above everything else

    // Background
    const background = this.add.rectangle(0, 0, popupWidth, popupHeight, 0x1a1a2e, 0.95);
    background.setStrokeStyle(3, 0xffdf00);

    // Title
    const titleText = this.add.text(0, -popupHeight / 2 + 30, '📚 Learning Point Discovered!', {
      fontSize: '20px',
      color: '#ffdf00',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    // Learning point text
    const pointText = this.add.text(0, -10, `"${learningPoint}"`, {
      fontSize: '18px',
      color: '#ffffff',
      fontStyle: 'italic',
      align: 'center',
      wordWrap: { width: popupWidth - 40 }
    }).setOrigin(0.5);

    // Instructions
    const instructionText = this.add.text(0, 30, 'Press I to view your inventory', {
      fontSize: '14px',
      color: '#cccccc',
      align: 'center'
    }).setOrigin(0.5);

    // Close button
    const closeButton = this.add.rectangle(0, popupHeight / 2 - 30, 100, 35, 0xffdf00);
    closeButton.setStrokeStyle(2, 0xffffff);
    closeButton.setInteractive({ useHandCursor: true });

    const closeButtonText = this.add.text(0, popupHeight / 2 - 30, 'Close', {
      fontSize: '16px',
      color: '#000000',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    closeButton.on('pointerdown', () => {
      this.closeLearningPopup();
      // Add to inventory when popup is closed
      this.addToInventory(learningPoint);
    });

    closeButton.on('pointerover', () => {
      closeButton.setFillStyle(0xffef20);
    });

    closeButton.on('pointerout', () => {
      closeButton.setFillStyle(0xffdf00);
    });

    this.learningPopup.add([background, titleText, pointText, instructionText, closeButton, closeButtonText]);

    // Auto-close after 5 seconds
    this.time.delayedCall(5000, () => {
      if (this.learningPopup) {
        this.closeLearningPopup();
        this.addToInventory(learningPoint);
      }
    });

    // Close with space key
    const spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    const closeHandler = () => {
      this.closeLearningPopup();
      this.addToInventory(learningPoint);
      spaceKey.off('down', closeHandler);
    };
    spaceKey.on('down', closeHandler);
  }

  private closeLearningPopup(): void {
    if (this.learningPopup) {
      this.learningPopup.destroy();
      this.learningPopup = null;
    }
  }

  private setupInventoryContainer(): void {
    // Create inventory container (initially hidden)
    this.inventoryContainer = this.add.container(0, 0);
    this.inventoryContainer.setScrollFactor(0);
    this.inventoryContainer.setDepth(1500);
    this.inventoryContainer.setVisible(false); // Hidden by default

    // Background for inventory
    const inventoryBg = this.add.rectangle(400, 100, 780, 120, 0x000000, 0.8);
    inventoryBg.setStrokeStyle(2, 0xffffff);

    // Title
    const title = this.add.text(400, 50, 'Inventory (Press I to close)', {
      fontSize: '16px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    this.inventoryContainer.add([inventoryBg, title]);
  }

  private toggleInventory(): void {
    if (!this.inventoryContainer) return;

    this.inventoryVisible = !this.inventoryVisible;
    this.inventoryContainer.setVisible(this.inventoryVisible);

    console.log(`Inventory ${this.inventoryVisible ? 'shown' : 'hidden'}`);
  }

  private addToInventory(learningPoint: string): void {
    if (!this.inventoryContainer) return;

    // Find next available inventory slot
    const itemsPerRow = 5;
    const itemIndex = this.inventoryItems.length;
    const row = Math.floor(itemIndex / itemsPerRow);
    const col = itemIndex % itemsPerRow;

    const inventoryX = 50 + (col * 140);
    const inventoryY = 80 + (row * 40);

    // Create draggable text item
    const inventoryItem = this.add.text(inventoryX, inventoryY, learningPoint, {
      fontSize: '14px',
      color: '#ffffff',
      backgroundColor: '#333333',
      padding: { x: 8, y: 4 },
      wordWrap: { width: 130 }
    }).setOrigin(0)
      .setDepth(1600)
      .setScrollFactor(0)
      .setInteractive({ draggable: true, useHandCursor: true });

    // Store original position for snap-back
    const originalX = inventoryX;
    const originalY = inventoryY;

    // Add enhanced drag functionality
    inventoryItem.on('dragstart', () => {
      console.log('Started dragging:', learningPoint);
      inventoryItem.setTint(0x00ff00); // Green tint when dragging
      inventoryItem.setDepth(2500); // Bring to front when dragging
      inventoryItem.setScale(1.2); // Make it bigger when dragging

      // Add glowing effect
      inventoryItem.setStroke('#00ff00', 2);
    });

    inventoryItem.on('drag', (pointer: any, dragX: number, dragY: number) => {
      inventoryItem.x = dragX;
      inventoryItem.y = dragY;

      // Debug: Log drag position and check if it's near drop zone
      if (this.wizardDropZone && this.currentWizardData) {
        const distance = Math.sqrt((dragX - 400) ** 2 + (dragY - 350) ** 2);
        if (distance < 100) {
          console.log('DRAG: Item near drop zone! Distance:', Math.round(distance), 'Item pos:', Math.round(dragX), Math.round(dragY), 'Will drop if distance ≤ 80');

          // Change item color when in drop range
          if (distance <= 80) {
            inventoryItem.setTint(0x00ff00); // Green when in drop range
          } else {
            inventoryItem.setTint(0xffff00); // Yellow when near but not in range
          }
        }
      }

      // Add trail effect (reduced frequency to avoid spam)
      if (Math.random() < 0.3) {
        const trail = this.add.text(dragX - 10, dragY - 10, learningPoint, {
          fontSize: '10px',
          color: '#ffffff'
        }).setDepth(2400).setAlpha(0.3);

        this.time.delayedCall(100, () => {
          if (trail && trail.active) {
            trail.destroy();
          }
        });
      }
    });

    inventoryItem.on('dragend', () => {
      console.log('DRAGEND: Ended dragging:', learningPoint);
      console.log('Final position:', inventoryItem.x, inventoryItem.y);

      // Check if dropped near wizard drop zone using distance
      let droppedSuccessfully = false;
      if (this.wizardDropZone && this.currentWizardData) {
        const distance = Math.sqrt((inventoryItem.x - 400) ** 2 + (inventoryItem.y - 350) ** 2);
        console.log('Distance to drop zone center:', Math.round(distance));

        if (distance <= 80) { // Generous drop distance
          console.log('SUCCESS: Item dropped within range!', distance);
          droppedSuccessfully = true;

          // Mark as dropped
          inventoryItem.setData('dropped', true);

          // Visual feedback in the wizard popup
          const dropZoneBg = this.wizardPopup?.list.find(obj => obj.type === 'Rectangle') as Phaser.GameObjects.Rectangle;
          if (dropZoneBg) {
            dropZoneBg.setFillStyle(0x4caf50, 0.9);
            dropZoneBg.setStrokeStyle(4, 0x00ff00, 1.0);
          }

          // Process the answer and handle item removal based on correctness
          this.time.delayedCall(500, () => {
            this.processWizardAnswer(learningPoint, inventoryItem, this.currentWizardData!);
          });
        } else {
          console.log('MISS: Item too far from drop zone. Distance:', Math.round(distance));
        }
      }

      inventoryItem.clearTint(); // Remove tint when drag ends
      inventoryItem.setDepth(1600); // Back to normal depth
      inventoryItem.setScale(1.0); // Back to normal size
      inventoryItem.setStroke('', 0); // Remove glow

      // Handle failed drops - snap back to original position
      if (!droppedSuccessfully) {
        console.log('Snapping back to original position:', originalX, originalY);
        this.tweens.add({
          targets: inventoryItem,
          x: originalX,
          y: originalY,
          duration: 300,
          ease: 'Back.easeOut'
        });
      }

      // Reset flag for next drag
      inventoryItem.setData('dropped', false);
    });

    // Add to inventory container and items array
    this.inventoryContainer.add(inventoryItem);
    this.inventoryItems.push(inventoryItem);

    console.log(`Added learning point to inventory: "${learningPoint}"`);
  }


  private respawnPlayer(): void {
    if (!this.player || !this.playerData || !this.lastSafePosition) return;

    // Flash the screen red briefly
    const flash = this.add.rectangle(400, 300, 800, 600, 0xff0000, 0.3)
      .setDepth(200)
      .setScrollFactor(0);

    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 500,
      onComplete: () => flash.destroy()
    });

    // Reset player position to last safe position
    this.player.x = this.lastSafePosition.x;
    this.player.y = this.lastSafePosition.y;
    this.playerData.position = { ...this.lastSafePosition };

    // Show respawn message
    const respawnText = this.add.text(400, 200, 'Respawned!', {
      fontSize: '32px',
      color: '#ff0000',
      backgroundColor: '#000000',
      padding: { x: 20, y: 10 }
    }).setOrigin(0.5)
      .setDepth(201)
      .setScrollFactor(0);

    // Remove message after 1.5 seconds
    this.time.delayedCall(1500, () => {
      respawnText.destroy();
    });

    console.log(`Player respawned at (${this.lastSafePosition.x}, ${this.lastSafePosition.y})`);
  }

  private checkDoorCollisions(): void {
    if (!this.player || !this.playerData || !this.roomLayout) return;

    const playerTileX = Math.floor(this.playerData.position.x / 32);
    const playerTileY = Math.floor(this.playerData.position.y / 32);

    // Check if player is on a door tile
    const tileSymbol = this.roomLayout.tiles[playerTileY]?.[playerTileX];
    if (tileSymbol === 'D') {
      // Find the door connection for this position
      const door = this.roomLayout.doors.find(d => d.x === playerTileX && d.y === playerTileY);
      if (door) {
        console.log(`Player stepped on door at (${playerTileX}, ${playerTileY}) leading to ${door.targetRoomId}`);
        this.transitionToRoom(door.targetRoomId);
      }
    }
  }

  private transitionToRoom(targetRoomId: string): void {
    if (!this.worldLayout) return;

    const targetRoom = this.worldLayout.rooms.find(room => room.id === targetRoomId);
    if (!targetRoom) {
      console.error(`Target room ${targetRoomId} not found`);
      return;
    }

    console.log(`Transitioning from ${this.currentRoomId} to ${targetRoomId}`);

    // Store previous room ID before updating
    const previousRoomId = this.currentRoomId;

    // Update current room
    this.currentRoomId = targetRoomId;
    this.roomLayout = targetRoom;

    // Clear existing content
    // Destroy enemy sprites before clearing the map
    this.enemies.forEach(enemy => enemy.destroy());
    this.enemies.clear();
    this.enemyData.clear();

    // Destroy treasure sprites
    this.treasures.forEach(treasure => treasure.destroy());
    this.treasures.clear();

    // Destroy wizard sprites
    this.wizards.forEach(wizard => wizard.destroy());
    this.wizards.clear();
    this.wizardQuestions.clear();

    if (this.tileMap) {
      this.tileMap.clear(true, true);  // Clear all children and destroy them
    }

    // Render new room
    this.renderTileMap();
    this.setupEnemies();
    this.setupTreasures();
    this.setupWizards();

    // Position player at the corresponding door in the new room
    this.positionPlayerAtDoor(previousRoomId);

    // Update collision map for new room
    this.updateCollisionForRoom();

    // Make sure player is visible and on top
    if (this.player) {
      this.player.setDepth(100);  // Ensure player is above tiles
      this.player.setVisible(true);
      this.player.setActive(true);
      console.log(`Player after transition: visible=${this.player.visible}, active=${this.player.active}, position=(${this.player.x}, ${this.player.y})`);
    }
  }

  private positionPlayerAtDoor(fromRoomId: string): void {
    if (!this.roomLayout || !this.player || !this.playerData) return;

    // Find the door that leads back to the previous room
    const entryDoor = this.roomLayout.doors.find(door => door.targetRoomId === fromRoomId);
    if (entryDoor) {
      // Position player at the door entrance
      const doorX = entryDoor.x * 32 + 16;
      const doorY = entryDoor.y * 32 + 16;

      // Offset slightly into the room based on direction
      let offsetX = 0, offsetY = 0;
      switch (entryDoor.direction) {
        case 'north': offsetY = 32; break;
        case 'south': offsetY = -32; break;
        case 'east': offsetX = -32; break;
        case 'west': offsetX = 32; break;
      }

      this.player.x = doorX + offsetX;
      this.player.y = doorY + offsetY;
      this.playerData.position = { x: this.player.x, y: this.player.y };

      // Update safe position for new room
      this.lastSafePosition = { x: this.player.x, y: this.player.y };

      console.log(`Player positioned at door entrance: (${this.player.x}, ${this.player.y})`);
      console.log(`Safe position updated for new room`);
    } else {
      // Fallback to random spawn if no corresponding door found
      const newSpawnPos = this.findWalkableSpawnPosition();
      this.player.x = newSpawnPos.x;
      this.player.y = newSpawnPos.y;
      this.playerData.position = newSpawnPos;
      this.lastSafePosition = { ...newSpawnPos };
      console.log(`Fallback spawn at: (${newSpawnPos.x}, ${newSpawnPos.y})`);
      console.log(`Safe position updated for fallback spawn`);
    }
  }

  private updateCollisionForRoom(): void {
    if (!this.roomLayout) return;

    // Create collision map for the current room
    const walkableMap: boolean[][] = [];
    for (let y = 0; y < this.roomLayout.height; y++) {
      const row: boolean[] = [];
      for (let x = 0; x < this.roomLayout.width; x++) {
        const tileSymbol = this.roomLayout.tiles[y]?.[x] || '.';
        const tileType = getTileBySymbol(tileSymbol);
        row.push(tileType?.walkable || false);
      }
      walkableMap.push(row);
    }

    this.collisionService.setTileBasedCollision(walkableMap, 32);
  }

  private updateEnemies(delta: number): void {
    const time = Date.now() * 0.001; // Convert to seconds

    this.enemyData.forEach((enemyInfo, enemyId) => {
      const { sprite, type, startX, startY, phase } = enemyInfo;
      const speed = 40; // Base movement speed
      const amplitude = 48; // How far they move from center

      switch (type) {
        case 0: // Vertical movement (slime)
          sprite.x = startX;
          sprite.y = startY + Math.sin(time * 2 + phase) * amplitude;
          break;

        case 1: // Horizontal movement (goblin)
          sprite.x = startX + Math.cos(time * 1.5 + phase) * amplitude;
          sprite.y = startY;
          break;

        default: // Circular movement (any additional enemy types)
          const radius = 32;
          sprite.x = startX + Math.cos(time + phase) * radius;
          sprite.y = startY + Math.sin(time + phase) * radius;
          break;
      }
    });
  }

  private showTileLegendFirst(): void {
    // Show tile legend first, then theme popup
    this.createTileLegendPopup();
  }

  private showThemePopup(): void {
    // Show theme popup second
    this.createThemePopup();
  }

  private createTileLegendPopup(): void {
    // Use actual screen coordinates, not world coordinates
    const popupWidth = 600;
    const popupHeight = 520;  // 30% taller (400 * 1.3 = 520)
    const popupX = 400;  // Center of 800px width
    const popupY = 300;  // Center of 600px height

    this.summaryPopup = this.add.container(popupX, popupY);
    this.summaryPopup.setScrollFactor(0);
    this.summaryPopup.setDepth(1000);

    const background = this.add.rectangle(0, 0, popupWidth, popupHeight, 0x000000, 0.9);
    background.setStrokeStyle(2, 0xffffff);

    const titleText = this.add.text(0, -popupHeight / 2 + 30, 'Current Game Elements', {
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    // Create legend using actual theme emojis
    const legendItems = [];

    if (this.themeEmojis) {
      const explanations = this.themeEmojis._explanations || {};

      // Game elements with GPT explanations
      legendItems.push(`${this.themeEmojis.player || '🧙‍♂️'} Player - ${explanations.player || 'You! Navigate and learn'}`);
      legendItems.push(`${this.themeEmojis.enemy1 || '👹'} Enemy 1 - ${explanations.enemy1 || 'Avoid these challenges'}`);
      legendItems.push(`${this.themeEmojis.enemy2 || '🐉'} Enemy 2 - ${explanations.enemy2 || 'Different obstacles'}`);
      legendItems.push(`${this.themeEmojis.treasure || '💰'} Treasure - ${explanations.treasure || 'Collect for learning points'}`);
      legendItems.push(`🧙‍♂️ Wizard - Answer questions to earn medals`);

      legendItems.push(''); // Empty line for spacing

      // Obstacles (non-walkable) with GPT explanations
      legendItems.push(`${this.themeEmojis.wall || '🧱'} Wall (#) - ${explanations.wall || 'Solid barriers'}`);
      legendItems.push(`${this.themeEmojis.tree || '🌳'} Tree (T) - ${explanations.tree || 'Large obstacles'}`);
      legendItems.push(`${this.themeEmojis.rock || '🪨'} Rock (R) - ${explanations.rock || 'Immovable barriers'}`);
      legendItems.push(`${this.themeEmojis.water || '💧'} Water (W) - ${explanations.water || 'Flowing barriers'}`);

      legendItems.push(''); // Empty line for spacing

      // Walkable surfaces with GPT explanations
      legendItems.push(`${this.themeEmojis.floor || '⬜'} Floor (.) - ${explanations.floor || 'Primary walking surface'}`);
      legendItems.push(`${this.themeEmojis.path || '🟫'} Path (+) - ${explanations.path || 'Walkable pathways'}`);
      legendItems.push(`${this.themeEmojis.stone || '⬛'} Stone (=) - ${explanations.stone || 'Hard walkable surface'}`);
      legendItems.push(`${this.themeEmojis.sand || '🟨'} Ground (s) - ${explanations.sand || 'Soft walkable terrain'}`);

      legendItems.push(''); // Empty line for spacing

      // Functional elements
      legendItems.push(`${this.themeEmojis.door || '🚪'} Door (D) - ${explanations.door || 'Room transitions'}`);
      legendItems.push(`${this.themeEmojis.decoration || '✨'} Decor (F) - ${explanations.decoration || 'Small decorative elements'}`);
    } else {
      // Fallback if emojis not loaded yet
      legendItems.push('🧙‍♂️ Player - You! Navigate and learn');
      legendItems.push('👹 Enemies - Avoid these challenges');
      legendItems.push('💰 Treasures - Collect for learning points');
      legendItems.push('🧙‍♂️ Wizards - Answer questions to earn medals');
      legendItems.push('🧱 Walls - Room boundaries');
      legendItems.push('⬜ Floor - Walkable ground');
    }

    const legendText = legendItems.join('\n');

    const summaryText = this.add.text(0, -20, legendText, {
      fontSize: '14px',
      color: '#ffffff',
      lineSpacing: 6,
      align: 'left',
      wordWrap: { width: popupWidth - 40 }
    }).setOrigin(0.5);

    const closeButton = this.add.rectangle(0, popupHeight / 2 - 40, 120, 40, 0x4444ff);
    closeButton.setStrokeStyle(2, 0xffffff);
    closeButton.setInteractive({ useHandCursor: true });

    const closeButtonText = this.add.text(0, popupHeight / 2 - 40, 'Continue', {
      fontSize: '18px',
      color: '#ffffff'
    }).setOrigin(0.5);

    closeButton.on('pointerdown', () => {
      this.closeSummaryPopup();
      // Show theme popup after closing tile legend
      this.showThemePopup();
    });

    closeButton.on('pointerover', () => {
      closeButton.setFillStyle(0x6666ff);
    });

    closeButton.on('pointerout', () => {
      closeButton.setFillStyle(0x4444ff);
    });

    this.summaryPopup.add([background, titleText, summaryText, closeButton, closeButtonText]);

    const spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    spaceKey.once('down', () => {
      this.closeSummaryPopup();
      // Show theme popup after closing tile legend
      this.showThemePopup();
    });
  }

  private createThemePopup(): void {
    // Use actual screen coordinates, not world coordinates
    const popupWidth = 600;
    const popupHeight = 300;
    const popupX = 400;  // Center of 800px width
    const popupY = 300;  // Center of 600px height

    this.summaryPopup = this.add.container(popupX, popupY);
    this.summaryPopup.setScrollFactor(0);
    this.summaryPopup.setDepth(1000);

    const background = this.add.rectangle(0, 0, popupWidth, popupHeight, 0x1a1a2e, 0.95);
    background.setStrokeStyle(3, 0x4caf50);

    const titleText = this.add.text(0, -popupHeight / 2 + 40, '🌟 Current Theme', {
      fontSize: '28px',
      color: '#4caf50',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    // Extract just the theme from mcpSummary for display
    let displayTheme = 'Classical Physics';
    if (this.mcpSummary) {
      const themeMatch = this.mcpSummary.match(/THEME:\s*(.+?)(?:\n|$)/i);
      if (themeMatch && themeMatch[1]) {
        displayTheme = themeMatch[1].trim();
      }
    }

    const themeText = this.add.text(0, -20, `"${displayTheme}"`, {
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'italic',
      align: 'center',
      wordWrap: { width: popupWidth - 60 }
    }).setOrigin(0.5);

    const infoText = this.add.text(0, 50, 'This theme influences the visual style of\nall generated game assets and environments', {
      fontSize: '16px',
      color: '#cccccc',
      align: 'center',
      lineSpacing: 4
    }).setOrigin(0.5);

    const closeButton = this.add.rectangle(0, popupHeight / 2 - 40, 140, 45, 0x4caf50);
    closeButton.setStrokeStyle(2, 0xffffff);
    closeButton.setInteractive({ useHandCursor: true });

    const closeButtonText = this.add.text(0, popupHeight / 2 - 40, 'Start Game', {
      fontSize: '18px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    closeButton.on('pointerdown', () => {
      this.closeSummaryPopup();
    });

    closeButton.on('pointerover', () => {
      closeButton.setFillStyle(0x66bb6a);
    });

    closeButton.on('pointerout', () => {
      closeButton.setFillStyle(0x4caf50);
    });

    this.summaryPopup.add([background, titleText, themeText, infoText, closeButton, closeButtonText]);

    const spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    spaceKey.once('down', () => {
      this.closeSummaryPopup();
    });
  }

  private closeSummaryPopup(): void {
    if (this.summaryPopup) {
      this.summaryPopup.destroy();
      this.summaryPopup = null;
    }
  }

  private async generateWizardQuestion(wizardId: string): Promise<void> {
    try {
      // Check if we already have a global question for this wizard
      if (this.globalWizardQuestions.has(wizardId)) {
        const existingQuestion = this.globalWizardQuestions.get(wizardId)!;
        this.wizardQuestions.set(wizardId, existingQuestion);
        console.log(`Using existing question for wizard ${wizardId}:`, existingQuestion.question);
        return;
      }

      // Get all available learning points from MCP summary
      let allLearningPoints: string[] = [];

      if (this.mcpSummary) {
        const learningMatch = this.mcpSummary.match(/MOST_RELEVANT_LEARNING_POINTS:\s*(.+?)(?:\n|$)/i);
        if (learningMatch && learningMatch[1]) {
          allLearningPoints = learningMatch[1].split(',').map(p => p.trim());
        }
      }

      // Fallback if no learning points found
      if (allLearningPoints.length === 0) {
        allLearningPoints = [
          'Newton\'s First Law',
          'Conservation of Energy',
          'Gravitational Force',
          'Momentum Transfer',
          'Kinetic Energy'
        ];
      }

      // Find unused learning points for this wizard
      const availablePoints = allLearningPoints.filter(point => !this.usedLearningPoints.has(point));

      // If all points are used, reset and use any point
      let correctAnswer: string;
      if (availablePoints.length === 0) {
        console.log('All learning points used, resetting for new questions');
        this.usedLearningPoints.clear();
        correctAnswer = allLearningPoints[Math.floor(Math.random() * allLearningPoints.length)];
      } else {
        // Select a random unused learning point
        correctAnswer = availablePoints[Math.floor(Math.random() * availablePoints.length)];
      }

      // Mark this learning point as used
      this.usedLearningPoints.add(correctAnswer);

      // Generate question using GPT-4 with room context
      const question = await this.generateQuestionWithGPT(correctAnswer, allLearningPoints, this.currentRoomId);
      const explanation = await this.generateExplanationWithGPT(correctAnswer);

      const questionData = {
        question,
        correctAnswer,
        explanation
      };

      // Store both locally and globally
      this.wizardQuestions.set(wizardId, questionData);
      this.globalWizardQuestions.set(wizardId, questionData);

      console.log(`Generated NEW question for wizard ${wizardId} in room ${this.currentRoomId}:`, { question, correctAnswer });
      console.log(`Used learning points so far:`, Array.from(this.usedLearningPoints));
    } catch (error) {
      console.error('Failed to generate wizard question:', error);
      // Fallback question with room-specific variation
      const fallbackAnswers = [
        'Conservation of Energy',
        'Newton\'s First Law',
        'Gravitational Force',
        'Momentum Transfer',
        'Kinetic Energy'
      ];

      // Use room ID to pick different fallback for each room
      const roomIndex = this.currentRoomId ? this.currentRoomId.charCodeAt(this.currentRoomId.length - 1) % fallbackAnswers.length : 0;
      const fallbackAnswer = fallbackAnswers[roomIndex];

      const fallbackQuestions = {
        'Conservation of Energy': 'Which principle states that energy cannot be created or destroyed, only transformed?',
        'Newton\'s First Law': 'Which law states that an object at rest stays at rest unless acted upon by a force?',
        'Gravitational Force': 'What force attracts objects with mass toward each other?',
        'Momentum Transfer': 'What occurs when moving objects collide and exchange motion?',
        'Kinetic Energy': 'What type of energy does a moving object possess?'
      };

      const questionData = {
        question: fallbackQuestions[fallbackAnswer as keyof typeof fallbackQuestions] || 'What is this concept?',
        correctAnswer: fallbackAnswer,
        explanation: `${fallbackAnswer} is an important concept in this field of study.`
      };

      this.wizardQuestions.set(wizardId, questionData);
      this.globalWizardQuestions.set(wizardId, questionData);
    }
  }

  private async generateQuestionWithGPT(correctAnswer: string, allAnswers: string[], roomId: string): Promise<string> {
    try {
      // Get the full webpage content from MCP connector
      let webpageContent = '';
      try {
        // Get the full raw webpage content, not just the processed summary
        webpageContent = await this.mcpConnector.getRawWebpageContent();

        // If we didn't get content, use the full MCP summary as fallback
        if (!webpageContent && this.mcpSummary) {
          webpageContent = this.mcpSummary;
        }
      } catch (error) {
        console.warn('Could not fetch full webpage content, using MCP summary');
        webpageContent = this.mcpSummary || '';
      }

      const prompt = WIZARD_PROMPTS.generateQuestion(correctAnswer, roomId, webpageContent);

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.OPENAI_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{
            role: 'user',
            content: prompt
          }],
          max_tokens: 150,
          temperature: 0.8  // Higher temperature for more variety
        })
      });

      const data = await response.json();
      return data.choices[0].message.content.trim();
    } catch (error) {
      console.error('Failed to generate question with GPT:', error);
      return `In room ${roomId}, what concept is represented by: ${correctAnswer}?`;
    }
  }

  private async generateExplanationWithGPT(correctAnswer: string): Promise<string> {
    try {
      // Get the full raw webpage content from MCP connector
      let webpageContent = '';
      try {
        webpageContent = await this.mcpConnector.getRawWebpageContent();

        // Fallback to processed summary if raw content not available
        if (!webpageContent) {
          webpageContent = await this.mcpConnector.getSummary();
        }
      } catch (error) {
        console.warn('Could not fetch webpage content for explanation, using summary');
        webpageContent = await this.mcpConnector.getSummary();
      }

      const prompt = WIZARD_PROMPTS.generateExplanation(correctAnswer, webpageContent);

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.OPENAI_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{
            role: 'user',
            content: prompt
          }],
          max_tokens: 200,
          temperature: 0.5
        })
      });

      const data = await response.json();
      return data.choices[0].message.content.trim();
    } catch (error) {
      console.error('Failed to generate explanation with GPT:', error);
      return `${correctAnswer} is an important concept in this field of study.`;
    }
  }

  private interactWithWizard(wizardId: string): void {
    const wizardData = this.wizardQuestions.get(wizardId);
    if (!wizardData) {
      console.error(`No question data found for wizard ${wizardId}`);
      return;
    }

    this.currentWizardId = wizardId;
    this.showWizardPopup(wizardData);
  }

  private showWizardPopup(wizardData: { question: string; correctAnswer: string; explanation: string }): void {
    if (this.wizardPopup) {
      this.wizardPopup.destroy();
    }

    const popupWidth = 600;
    const popupHeight = 400;
    const popupX = 400;
    const popupY = 300;

    this.wizardPopup = this.add.container(popupX, popupY);
    this.wizardPopup.setScrollFactor(0);
    this.wizardPopup.setDepth(3000);

    // Background
    const background = this.add.rectangle(0, 0, popupWidth, popupHeight, 0x2a1a4a, 0.95);
    background.setStrokeStyle(3, 0x9966ff);

    // Wizard title
    const titleText = this.add.text(0, -popupHeight / 2 + 30, '🧙‍♂️ Wise Wizard', {
      fontSize: '24px',
      color: '#9966ff',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    // Speak the wizard greeting and question
    this.speechService.speakWizardText(`Greetings, young learner! ${wizardData.question}`);

    // Question text
    const questionText = this.add.text(0, -popupHeight / 2 + 80, wizardData.question, {
      fontSize: '16px',
      color: '#ffffff',
      align: 'center',
      wordWrap: { width: popupWidth - 60 }
    }).setOrigin(0.5);

    // Instructions
    const instructionText = this.add.text(0, -popupHeight / 2 + 140, 'Open inventory (I) and drag the correct answer here:', {
      fontSize: '14px',
      color: '#cccccc',
      align: 'center'
    }).setOrigin(0.5);

    // Create drop zone for answers
    this.createWizardDropZone(wizardData);

    // Close button
    const closeButton = this.add.rectangle(0, popupHeight / 2 - 30, 100, 35, 0x666666);
    closeButton.setStrokeStyle(2, 0xffffff);
    closeButton.setInteractive({ useHandCursor: true });

    const closeButtonText = this.add.text(0, popupHeight / 2 - 30, 'Close', {
      fontSize: '16px',
      color: '#ffffff'
    }).setOrigin(0.5);

    closeButton.on('pointerdown', () => {
      this.closeWizardPopup();
    });

    this.wizardPopup.add([background, titleText, questionText, instructionText, closeButton, closeButtonText]);
  }

  private createWizardDropZone(wizardData: { question: string; correctAnswer: string; explanation: string }): void {
    if (!this.wizardPopup) return;

    this.currentWizardData = wizardData;

    // Create highly visible drop zone
    const dropZoneWidth = 450;
    const dropZoneHeight = 120;
    const dropZoneBg = this.add.rectangle(0, 50, dropZoneWidth, dropZoneHeight, 0x2a1a4a, 0.9);
    dropZoneBg.setStrokeStyle(4, 0xffdf00, 1.0); // Bright yellow border

    // Add animated dashed border effect
    const innerBorder = this.add.rectangle(0, 50, dropZoneWidth - 10, dropZoneHeight - 10, 0x000000, 0);
    innerBorder.setStrokeStyle(2, 0x9966ff, 0.8);

    // Pulsing animation for visibility
    this.tweens.add({
      targets: [dropZoneBg, innerBorder],
      alpha: { from: 0.9, to: 0.6 },
      duration: 1000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // Large, clear drop zone text
    const dropText = this.add.text(0, 35, '🎯 DROP ANSWER HERE 🎯', {
      fontSize: '18px',
      color: '#ffdf00',
      fontStyle: 'bold',
      align: 'center'
    }).setOrigin(0.5);

    // Secondary instruction text
    const instructText = this.add.text(0, 65, 'Drag learning points from inventory (Press I)', {
      fontSize: '12px',
      color: '#cccccc',
      align: 'center'
    }).setOrigin(0.5);

    // Simple distance-based drop detection (no complex zones needed)
    // Just create a reference zone for position but don't use Phaser's drop events
    this.wizardDropZone = this.add.zone(400, 350, dropZoneWidth, dropZoneHeight);
    this.wizardDropZone.setScrollFactor(0);
    this.wizardDropZone.setDepth(3001);

    // Add a subtle debug circle to show the drop area
    const dropCircle = this.add.circle(400, 350, 80, 0x00ff00, 0.2);
    dropCircle.setScrollFactor(0);
    dropCircle.setDepth(3000);
    dropCircle.setStrokeStyle(2, 0x00ff00, 0.5);

    // Store debug graphics for cleanup
    this.wizardDebugGraphics.push(dropCircle);

    console.log('Created distance-based drop detection at (400, 350) with 80px radius');

    this.wizardPopup.add([dropZoneBg, innerBorder, dropText, instructText]);

    // Show inventory instruction if no items
    if (this.inventoryItems.length === 0) {
      const noItemsText = this.add.text(0, 140, '⚠️ You need to collect treasure chests first\nto gather learning points!', {
        fontSize: '16px',
        color: '#ff6666',
        align: 'center',
        fontStyle: 'bold'
      }).setOrigin(0.5);

      this.wizardPopup.add(noItemsText);
    } else {
      const inventoryHint = this.add.text(0, 140, `📦 You have ${this.inventoryItems.length} learning point(s) in your inventory\nPress 'I' to open inventory`, {
        fontSize: '14px',
        color: '#66ccff',
        align: 'center'
      }).setOrigin(0.5);

      this.wizardPopup.add(inventoryHint);
    }
  }

  private processWizardAnswer(selectedAnswer: string, inventoryItem: Phaser.GameObjects.Text, wizardData: { question: string; correctAnswer: string; explanation: string }): void {
    const isCorrect = selectedAnswer.toLowerCase().trim() === wizardData.correctAnswer.toLowerCase().trim();

    console.log('Processing wizard answer:', selectedAnswer, 'Correct:', isCorrect);

    if (isCorrect) {
      console.log('Correct answer! Item returns to inventory (never removed).');
      // Correct answer - item returns to inventory, never removed
      inventoryItem.setData('dropped', false); // This will make it snap back

      // Special effects for correct answer
      this.playCorrectAnswerEffects();
      this.awardMedal();
      this.makeWizardDisappear();

      this.showWizardResult(true, wizardData.explanation);
    } else {
      console.log('Wrong answer! Item returns to inventory.');
      // Wrong answer - item returns to inventory
      inventoryItem.setData('dropped', false); // This will make it snap back
      this.showWizardResult(false, `Incorrect. The correct answer is: ${wizardData.correctAnswer}`);
    }
  }

  private removeInventoryItem(itemToRemove: Phaser.GameObjects.Text): void {
    // Remove from inventory items array
    const index = this.inventoryItems.indexOf(itemToRemove);
    if (index > -1) {
      this.inventoryItems.splice(index, 1);
    }

    // Remove from inventory container
    if (this.inventoryContainer) {
      this.inventoryContainer.remove(itemToRemove);
    }

    // Destroy the item
    itemToRemove.destroy();

    console.log(`Removed item from inventory. Remaining items: ${this.inventoryItems.length}`);
  }

  private selectWizardAnswer(selectedAnswer: string, wizardData: { question: string; correctAnswer: string; explanation: string }): void {
    const isCorrect = selectedAnswer.toLowerCase().trim() === wizardData.correctAnswer.toLowerCase().trim();

    if (isCorrect) {
      this.showWizardResult(true, wizardData.explanation);
    } else {
      this.showWizardResult(false, `Incorrect. The correct answer is: ${wizardData.correctAnswer}`);
    }
  }

  private showWizardResult(isCorrect: boolean, message: string): void {
    this.closeWizardPopup();

    // Speak the result
    const resultSpeech = isCorrect
      ? `Excellent! You are correct! ${message}`
      : `Not quite right. ${message}`;
    this.speechService.speakWizardText(resultSpeech);

    const resultWidth = 500;
    const resultHeight = isCorrect ? 500 : 250; // Double height for correct answers
    const resultX = 400;
    const resultY = 300;

    const resultPopup = this.add.container(resultX, resultY);
    resultPopup.setScrollFactor(0);
    resultPopup.setDepth(3500);

    // Background
    const bgColor = isCorrect ? 0x1a4a1a : 0x4a1a1a;
    const borderColor = isCorrect ? 0x4caf50 : 0xff5555;

    const background = this.add.rectangle(0, 0, resultWidth, resultHeight, bgColor, 0.95);
    background.setStrokeStyle(3, borderColor);

    // Result title
    const resultTitle = this.add.text(0, -resultHeight / 2 + 30, isCorrect ? '✅ Correct!' : '❌ Incorrect', {
      fontSize: '24px',
      color: isCorrect ? '#4caf50' : '#ff5555',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    // Explanation
    const explanationText = this.add.text(0, -20, message, {
      fontSize: '16px',
      color: '#ffffff',
      align: 'center',
      wordWrap: { width: resultWidth - 60 }
    }).setOrigin(0.5);

    // Close button
    const closeButton = this.add.rectangle(0, resultHeight / 2 - 30, 120, 35, borderColor);
    closeButton.setStrokeStyle(2, 0xffffff);
    closeButton.setInteractive({ useHandCursor: true });

    const closeButtonText = this.add.text(0, resultHeight / 2 - 30, 'Continue', {
      fontSize: '16px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    closeButton.on('pointerdown', () => {
      resultPopup.destroy();
    });

    resultPopup.add([background, resultTitle, explanationText, closeButton, closeButtonText]);

    // Auto-close after 8 seconds
    this.time.delayedCall(8000, () => {
      if (resultPopup && resultPopup.active) {
        resultPopup.destroy();
      }
    });
  }

  private closeWizardPopup(): void {
    // Stop any ongoing speech when closing wizard popup
    this.speechService.stopSpeaking();

    if (this.wizardPopup) {
      this.wizardPopup.destroy();
      this.wizardPopup = null;
    }
    if (this.wizardDropZone) {
      this.wizardDropZone.destroy();
      this.wizardDropZone = null;
    }

    // Clean up all wizard debug graphics
    this.wizardDebugGraphics.forEach(graphic => {
      if (graphic && graphic.active) {
        graphic.destroy();
      }
    });
    this.wizardDebugGraphics = [];

    this.currentWizardId = null;
    this.currentWizardData = null;

    console.log('Wizard popup and debug graphics cleaned up');
  }

  private playCorrectAnswerEffects(): void {
    // Golden sparkle effect around the wizard
    if (this.currentWizardId) {
      const wizard = this.wizards.get(this.currentWizardId);
      if (wizard) {
        // Create sparkle particles around the wizard
        for (let i = 0; i < 12; i++) {
          const angle = (i / 12) * Math.PI * 2;
          const radius = 50;
          const sparkleX = wizard.x + Math.cos(angle) * radius;
          const sparkleY = wizard.y + Math.sin(angle) * radius;

          const sparkle = this.add.text(sparkleX, sparkleY, '✨', {
            fontSize: '24px'
          }).setOrigin(0.5, 0.5).setDepth(200);

          // Animate sparkles
          this.tweens.add({
            targets: sparkle,
            x: wizard.x,
            y: wizard.y,
            alpha: 0,
            scale: 2,
            duration: 1000,
            ease: 'Quart.easeOut',
            onComplete: () => sparkle.destroy()
          });
        }

        // Flash the wizard with golden light
        this.tweens.add({
          targets: wizard,
          scaleX: 1.5,
          scaleY: 1.5,
          alpha: { from: 1, to: 0.3 },
          duration: 200,
          yoyo: true,
          repeat: 3,
          ease: 'Sine.easeInOut'
        });
      }
    }

    // Screen flash effect
    const flash = this.add.rectangle(400, 300, 800, 600, 0xffd700, 0.3)
      .setDepth(250)
      .setScrollFactor(0);

    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 800,
      ease: 'Quart.easeOut',
      onComplete: () => flash.destroy()
    });

    // Sound effect text
    const soundText = this.add.text(400, 200, '🎉 CORRECT! 🎉', {
      fontSize: '48px',
      color: '#ffd700',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 6
    }).setOrigin(0.5)
      .setDepth(300)
      .setScrollFactor(0);

    this.tweens.add({
      targets: soundText,
      y: 150,
      scaleX: 1.2,
      scaleY: 1.2,
      alpha: 0,
      duration: 2000,
      ease: 'Back.easeOut',
      onComplete: () => soundText.destroy()
    });
  }

  private awardMedal(): void {
    // Create a medal that appears and flies to the top corner
    const medal = this.add.text(400, 300, '🏆', {
      fontSize: '64px'
    }).setOrigin(0.5, 0.5)
      .setDepth(400)
      .setScrollFactor(0);

    // Scale up with bounce
    this.tweens.add({
      targets: medal,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 300,
      ease: 'Back.easeOut'
    });

    // Show medal text
    const medalText = this.add.text(400, 380, 'WISDOM MEDAL EARNED!', {
      fontSize: '24px',
      color: '#ffd700',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4
    }).setOrigin(0.5)
      .setDepth(400)
      .setScrollFactor(0);

    // After 2 seconds, fly medal to corner
    this.time.delayedCall(2000, () => {
      this.tweens.add({
        targets: medal,
        x: 750,
        y: 50,
        scaleX: 0.5,
        scaleY: 0.5,
        duration: 1000,
        ease: 'Quart.easeInOut',
        onComplete: () => {
          // Keep medal in corner as permanent achievement
          medal.setAlpha(0.8);
        }
      });

      this.tweens.add({
        targets: medalText,
        alpha: 0,
        duration: 500,
        onComplete: () => medalText.destroy()
      });
    });

    console.log('Medal awarded! 🏆');
  }

  private makeWizardDisappear(): void {
    if (this.currentWizardId) {
      const wizard = this.wizards.get(this.currentWizardId);
      if (wizard) {
        // IMMEDIATELY remove wizard from collision detection to prevent re-triggering
        this.wizards.delete(this.currentWizardId);
        console.log(`Wizard ${this.currentWizardId} removed from collision detection`);

        // Create magical disappearance effect
        const disappearText = this.add.text(wizard.x, wizard.y - 40, '✨ Mission Complete ✨', {
          fontSize: '16px',
          color: '#9966ff',
          fontStyle: 'italic'
        }).setOrigin(0.5)
          .setDepth(250);

        // Fade out text
        this.tweens.add({
          targets: disappearText,
          y: wizard.y - 80,
          alpha: 0,
          duration: 2000,
          onComplete: () => disappearText.destroy()
        });

        // Create swirling magic effect
        for (let i = 0; i < 8; i++) {
          const magic = this.add.text(wizard.x, wizard.y, '✨', {
            fontSize: '16px'
          }).setOrigin(0.5, 0.5).setDepth(220);

          const angle = (i / 8) * Math.PI * 2;
          const radius = 60;

          this.tweens.add({
            targets: magic,
            x: wizard.x + Math.cos(angle) * radius,
            y: wizard.y + Math.sin(angle) * radius,
            alpha: 0,
            duration: 1500 + (i * 100),
            ease: 'Quart.easeOut',
            onComplete: () => magic.destroy()
          });
        }

        // Make wizard fade out and disappear
        this.tweens.add({
          targets: wizard,
          alpha: 0,
          scaleX: 0.1,
          scaleY: 0.1,
          duration: 1500,
          ease: 'Quart.easeIn',
          onComplete: () => {
            wizard.destroy();
            console.log(`Wizard ${this.currentWizardId} sprite destroyed`);
          }
        });
      }
    }
  }

  private handleEscapeKey(): void {
    // Close popups in order of priority (highest depth first)
    if (this.wizardPopup) {
      console.log('ESC: Closing wizard popup');
      this.closeWizardPopup();
      return;
    }

    if (this.learningPopup) {
      console.log('ESC: Closing learning points popup');
      this.closeLearningPopup();
      return;
    }

    if (this.summaryPopup) {
      console.log('ESC: Closing summary popup');
      this.closeSummaryPopup();
      return;
    }

    if (this.inventoryVisible) {
      console.log('ESC: Closing inventory');
      this.toggleInventory();
      return;
    }

    // If no popups are open, stop any playing sounds
    if (this.speechService.isEnabledSpeech()) {
      console.log('ESC: Stopping any playing sounds');
      this.speechService.stopSpeaking();
    } else {
      console.log('ESC: No popups to close');
    }
  }

}
