import Phaser from 'phaser';
import { Area, Player, Enemy, Position } from '../models/GameModels';
import CollisionService from '../services/CollisionService';
import MCPConnector from '../services/MCPConnector';
import ImageGenerationService, { GeneratedImages } from '../services/ImageGenerationService';
import { TILE_TYPES, getTileBySymbol, RoomLayout, WorldLayout, DoorConnection } from '../config/tiles';

export default class GameScene extends Phaser.Scene {
  private currentArea: Area | null = null;
  private player: Phaser.GameObjects.Sprite | null = null;
  private playerData: Player | null = null;
  private lastSafePosition: Position | null = null;
  private enemies: Map<string, Phaser.GameObjects.Sprite> = new Map();
  private enemyData: Map<string, { sprite: Phaser.GameObjects.Sprite; type: number; startX: number; startY: number; phase: number }> = new Map();
  private treasures: Map<string, Phaser.GameObjects.Sprite> = new Map();
  private inventoryItems: Phaser.GameObjects.Text[] = [];
  private inventoryContainer: Phaser.GameObjects.Container | null = null;
  private inventoryVisible: boolean = false;
  private learningPopup: Phaser.GameObjects.Container | null = null;
  private collisionService: CollisionService;
  private mcpConnector: MCPConnector;
  private imageGenerator: ImageGenerationService;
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

  constructor() {
    super({ key: 'GameScene' });
    this.collisionService = new CollisionService();
    this.mcpConnector = new MCPConnector();
    this.imageGenerator = new ImageGenerationService();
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

  private renderTileMap(): void {
    if (!this.roomLayout || !this.generatedImages?.tiles) return;

    this.tileMap = this.add.group();

    for (let row = 0; row < this.roomLayout.height; row++) {
      for (let col = 0; col < this.roomLayout.width; col++) {
        const tileSymbol = this.roomLayout.tiles[row]?.[col];
        if (!tileSymbol) continue;

        const tileType = getTileBySymbol(tileSymbol);
        if (!tileType) continue;

        const tileUrl = this.generatedImages.tiles[tileType.id];
        if (!tileUrl) continue;

        const x = col * 32;
        const y = row * 32;

        const tileKey = `tile_${tileType.id}`;
        const tileSprite = this.add.sprite(x, y, tileKey);
        tileSprite.setOrigin(0, 0);
        tileSprite.setDisplaySize(32, 32);
        tileSprite.setDepth(1);  // Tiles are at depth 1, player is at depth 100

        this.tileMap.add(tileSprite);
      }
    }

    console.log(`Rendered tile map: ${this.roomLayout.width}x${this.roomLayout.height} tiles`);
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

    // Render tile map or fallback to background image
    if (this.roomLayout && this.generatedImages?.tiles) {
      this.renderTileMap();
      this.setupTileBasedCollision();
    } else {
      // Fallback to background image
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
    this.setupInteractables();

    this.cursors = this.input.keyboard!.createCursorKeys();

    // Set up inventory toggle key
    const iKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.I);
    iKey.on('down', () => {
      this.toggleInventory();
    });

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

    const playerKey = (this.generatedImages?.playerSprite) ? 'ai_player' : 'player';
    console.log('Setting up player with key:', playerKey);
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

    this.player = this.add.sprite(
      spawnPosition.x,
      spawnPosition.y,
      playerKey
    );

    // Set player depth to ensure it's above tiles
    this.player.setDepth(100);

    // Save initial spawn position
    this.lastSafePosition = { ...spawnPosition };

    console.log('Player sprite created:', this.player);
    console.log('Player position after creation:', this.player.x, this.player.y);
    console.log('Initial safe position saved:', this.lastSafePosition);

    // Scale AI-generated sprites to 32x32
    if (this.generatedImages?.playerSprite) {
      this.player.setDisplaySize(32, 32);
      console.log('Player sprite scaled to 32x32');
    }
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
      const numEnemyTypes = this.generatedImages?.enemySprites?.length || 2;
      const enemyTypeIndex = index % numEnemyTypes;

      const enemyKey = (this.generatedImages?.enemySprites && this.generatedImages.enemySprites[enemyTypeIndex])
        ? `ai_enemy_${enemyTypeIndex}`
        : 'enemy';

      console.log(`Setting up enemy ${index} with type ${enemyTypeIndex} and key:`, enemyKey);
      console.log(`Enemy sprite URL:`, this.generatedImages?.enemySprites?.[enemyTypeIndex]);
      console.log(`Enemy spawn position:`, spawnPoint.position);

      const enemy = this.add.sprite(
        spawnPoint.position.x,
        spawnPoint.position.y,
        enemyKey
      );

      // Set enemy depth to appear above tiles but below player
      enemy.setDepth(50); // Tiles are at 1, enemies at 50, player at 100

      // Scale AI-generated enemy sprites to 32x32
      if (this.generatedImages?.enemySprites && this.generatedImages.enemySprites[enemyTypeIndex]) {
        enemy.setDisplaySize(32, 32);
        console.log(`Enemy ${index} sprite scaled to 32x32`);
      }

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
      const treasureKey = (this.generatedImages?.treasureSprites && this.generatedImages.treasureSprites[0])
        ? `ai_treasure_0`
        : 'chest';

      const treasureSprite = this.add.sprite(
        position.x,
        position.y,
        treasureKey
      );

      // Set depth above tiles but below player
      treasureSprite.setDepth(25);

      // Scale AI-generated treasure sprites to 32x32
      if (this.generatedImages?.treasureSprites && this.generatedImages.treasureSprites[0]) {
        treasureSprite.setDisplaySize(32, 32);
      }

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

  private setupInteractables(): void {
    if (!this.currentArea) return;

    this.currentArea.interactables.forEach((interactable, index) => {
      if (interactable.type === 'chest') {
        const treasureKey = (this.generatedImages?.treasureSprites && this.generatedImages.treasureSprites[0])
          ? `ai_treasure_0`
          : 'chest';
        const treasureSprite = this.add.sprite(
          interactable.position.x,
          interactable.position.y,
          treasureKey
        );

        // Scale AI-generated treasure sprites to 32x32
        if (this.generatedImages?.treasureSprites && this.generatedImages.treasureSprites[0]) {
          treasureSprite.setDisplaySize(32, 32);
        }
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

  private async collectTreasure(treasureId: string, treasureSprite: Phaser.GameObjects.Sprite): Promise<void> {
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

    // Add drag functionality
    inventoryItem.on('dragstart', () => {
      inventoryItem.setTint(0xffff00); // Yellow tint when dragging
    });

    inventoryItem.on('drag', (pointer: any, dragX: number, dragY: number) => {
      inventoryItem.x = dragX;
      inventoryItem.y = dragY;
    });

    inventoryItem.on('dragend', () => {
      inventoryItem.clearTint(); // Remove tint when drag ends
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

    if (this.tileMap) {
      this.tileMap.clear(true, true);  // Clear all children and destroy them
    }

    // Render new room
    this.renderTileMap();
    this.setupEnemies();
    this.setupTreasures();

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
    const popupWidth = 500;
    const popupHeight = 360;  // Increased height for more lines
    const popupX = 400;  // Center of 800px width
    const popupY = 300;  // Center of 600px height

    this.summaryPopup = this.add.container(popupX, popupY);
    this.summaryPopup.setScrollFactor(0);
    this.summaryPopup.setDepth(1000);

    const background = this.add.rectangle(0, 0, popupWidth, popupHeight, 0x000000, 0.9);
    background.setStrokeStyle(2, 0xffffff);

    const titleText = this.add.text(0, -popupHeight / 2 + 30, 'Tile Legend', {
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    // Create tile legend text
    const legendItems = [
      '🟩 Grass (.) - Walkable ground',
      '🌳 Tree (T) - Blocks movement',
      '🪨 Rock (R) - Blocks movement',
      '💧 Water (W) - Blocks movement',
      '🧱 Wall (#) - Room boundaries',
      '🚪 Door (D) - Room transitions',
      '🌸 Flowers (F) - Decorative, walkable',
      '🟫 Dirt (+) - Walkable path',
      '⬜ Stone (=) - Walkable floor',
      '🟨 Sand (s) - Walkable terrain'
    ];

    const legendText = legendItems.join('\n');

    const summaryText = this.add.text(0, 0, legendText, {
      fontSize: '16px',
      color: '#ffffff',
      lineSpacing: 8,
      align: 'left'
    }).setOrigin(0.5);

    const closeButton = this.add.rectangle(0, popupHeight / 2 - 40, 120, 40, 0x4444ff);
    closeButton.setStrokeStyle(2, 0xffffff);
    closeButton.setInteractive({ useHandCursor: true });

    const closeButtonText = this.add.text(0, popupHeight / 2 - 40, 'Close', {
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
    let displayTheme = this.mcpSummary || 'Classical Physics';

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

}
