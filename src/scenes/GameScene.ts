import Phaser from 'phaser';
import { Area, Player, Enemy, Position } from '../models/GameModels';
import CollisionService from '../services/CollisionService';
import MCPConnector from '../services/MCPConnector';

export default class GameScene extends Phaser.Scene {
  private currentArea: Area | null = null;
  private player: Phaser.GameObjects.Sprite | null = null;
  private playerData: Player | null = null;
  private enemies: Map<string, Phaser.GameObjects.Sprite> = new Map();
  private collisionService: CollisionService;
  private mcpConnector: MCPConnector;
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private backgroundImage: Phaser.GameObjects.Image | null = null;
  private summaryPopup: Phaser.GameObjects.Container | null = null;

  constructor() {
    super({ key: 'GameScene' });
    this.collisionService = new CollisionService();
    this.mcpConnector = new MCPConnector();
  }

  preload(): void {
    this.loadMockAssets();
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

    this.load.image('background', mockArea.backgroundUrl);
    this.load.image('collision', mockArea.collisionMapUrl);
    this.load.image('player', 'https://via.placeholder.com/32x32/0000ff/ffffff?text=P');
    this.load.image('enemy', 'https://via.placeholder.com/32x32/ff0000/ffffff?text=E');
    this.load.image('chest', 'https://via.placeholder.com/32x32/ffff00/ffffff?text=C');
  }

  async create(): Promise<void> {
    if (!this.currentArea) return;

    this.backgroundImage = this.add.image(0, 0, 'background').setOrigin(0, 0);

    await this.collisionService.loadCollisionMap(
      this.currentArea.collisionMapUrl,
      this.currentArea.width,
      this.currentArea.height
    ).catch(() => {
      console.log('Using default walkable area (no collision map loaded)');
    });

    this.setupPlayer();
    this.setupEnemies();
    this.setupInteractables();

    this.cursors = this.input.keyboard!.createCursorKeys();

    this.cameras.main.setBounds(0, 0, this.currentArea.width, this.currentArea.height);
    this.cameras.main.startFollow(this.player!);
    this.cameras.main.setZoom(1.5);

    this.add.text(10, 10, 'Arrow keys to move', {
      fontSize: '14px',
      color: '#ffffff'
    }).setScrollFactor(0);

    this.showMCPSummary();
  }

  private setupPlayer(): void {
    if (!this.currentArea) return;

    const spawnPoint = this.currentArea.spawnPoints.find(sp => sp.type === 'player');
    if (!spawnPoint) return;

    this.playerData = {
      id: 'player',
      name: 'Hero',
      position: spawnPoint.position,
      spriteUrl: '',
      health: 100,
      maxHealth: 100,
      stamina: 100,
      maxStamina: 100,
      speed: 160,
      hitboxRadius: 12,
      state: 'idle',
      facing: 'down',
      inventory: [],
      abilities: []
    };

    this.player = this.add.sprite(
      spawnPoint.position.x,
      spawnPoint.position.y,
      'player'
    );
  }

  private setupEnemies(): void {
    if (!this.currentArea) return;

    this.currentArea.spawnPoints
      .filter(sp => sp.type === 'enemy')
      .forEach(spawnPoint => {
        const enemy = this.add.sprite(
          spawnPoint.position.x,
          spawnPoint.position.y,
          'enemy'
        );
        this.enemies.set(spawnPoint.id, enemy);
      });
  }

  private setupInteractables(): void {
    if (!this.currentArea) return;

    this.currentArea.interactables.forEach(interactable => {
      if (interactable.type === 'chest') {
        this.add.sprite(
          interactable.position.x,
          interactable.position.y,
          'chest'
        );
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

      const validPosition = this.collisionService.getValidPosition(
        { x: this.player.x, y: this.player.y },
        { x: newX, y: newY },
        this.playerData.hitboxRadius
      );

      this.player.x = validPosition.x;
      this.player.y = validPosition.y;
      this.playerData.position = validPosition;
      this.playerData.state = 'walking';
    } else {
      this.playerData.state = 'idle';
    }

    this.updateEnemies(delta);
  }

  private updateEnemies(delta: number): void {
    this.enemies.forEach(enemy => {
      const wobble = Math.sin(Date.now() * 0.003) * 2;
      enemy.y += wobble * (delta / 1000) * 30;
    });
  }

  private async showMCPSummary(): Promise<void> {
    try {
      const summary = await this.mcpConnector.getSummary();
      this.createSummaryPopup(summary);
    } catch (error) {
      console.error('Failed to get MCP summary:', error);
      this.createSummaryPopup('Failed to connect to MCP server');
    }
  }

  private createSummaryPopup(text: string): void {
    const screenWidth = this.cameras.main.width;
    const screenHeight = this.cameras.main.height;
    const popupWidth = 500;
    const popupHeight = 300;
    const popupX = screenWidth / 2;
    const popupY = screenHeight / 2;

    this.summaryPopup = this.add.container(popupX, popupY);
    this.summaryPopup.setScrollFactor(0);
    this.summaryPopup.setDepth(1000);
    this.summaryPopup.setScale(1 / this.cameras.main.zoom);

    const background = this.add.rectangle(0, 0, popupWidth, popupHeight, 0x000000, 0.9);
    background.setStrokeStyle(2, 0xffffff);

    const titleText = this.add.text(0, -popupHeight / 2 + 30, 'MCP Server Summary', {
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    const summaryText = this.add.text(0, 0, text, {
      fontSize: '16px',
      color: '#ffffff',
      wordWrap: { width: popupWidth - 40 },
      align: 'center'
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
    });
  }

  private closeSummaryPopup(): void {
    if (this.summaryPopup) {
      this.summaryPopup.destroy();
      this.summaryPopup = null;
    }
  }
}