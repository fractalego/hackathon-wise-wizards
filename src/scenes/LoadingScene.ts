import Phaser from 'phaser';
import MCPConnector from '../services/MCPConnector';
import ImageGenerationService, { GeneratedImages } from '../services/ImageGenerationService';
import { GAME_PROMPTS } from '../config/prompts';

export default class LoadingScene extends Phaser.Scene {
  private mcpConnector: MCPConnector;
  private imageGenerator: ImageGenerationService;
  private progressBar: Phaser.GameObjects.Graphics | null = null;
  private progressText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private currentProgress: number = 0;
  private totalSteps: number = 4; // tiles, room layout, player, enemies, treasures
  private generatedImages: GeneratedImages | null = null;
  private mcpSummary: string = '';

  constructor() {
    super({ key: 'LoadingScene' });
    this.mcpConnector = new MCPConnector();
    this.imageGenerator = new ImageGenerationService();
  }

  create(): void {
    this.createUI();
    this.startImageGeneration();
  }

  private createUI(): void {
    // Background
    this.add.rectangle(400, 300, 800, 600, 0x1a1a1a);

    // Title
    this.add.text(400, 150, 'Generating Game Assets', {
      fontSize: '32px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(0.5);

    // Progress bar background
    const progressBg = this.add.rectangle(400, 300, 400, 30, 0x333333);
    progressBg.setStrokeStyle(2, 0xffffff);

    // Progress bar
    this.progressBar = this.add.graphics();
    this.updateProgressBar();

    // Progress text
    this.progressText = this.add.text(400, 340, '0%', {
      fontSize: '20px',
      color: '#ffffff'
    }).setOrigin(0.5);

    // Status text
    this.statusText = this.add.text(400, 380, 'Initializing...', {
      fontSize: '16px',
      color: '#cccccc'
    }).setOrigin(0.5);

    // Instructions
    this.add.text(400, 450, 'Please wait while we generate your personalized game assets', {
      fontSize: '14px',
      color: '#999999'
    }).setOrigin(0.5);
  }

  private updateProgressBar(): void {
    if (!this.progressBar) return;

    const progressPercentage = this.currentProgress / this.totalSteps;
    const barWidth = 396; // 400 - 4 for padding
    const barHeight = 26; // 30 - 4 for padding

    this.progressBar.clear();
    this.progressBar.fillStyle(0x4CAF50);
    this.progressBar.fillRect(202, 287, barWidth * progressPercentage, barHeight);

    if (this.progressText) {
      this.progressText.setText(`${Math.round(progressPercentage * 100)}%`);
    }
  }

  private updateStatus(status: string): void {
    if (this.statusText) {
      this.statusText.setText(status);
    }
  }

  private incrementProgress(): void {
    this.currentProgress++;
    this.updateProgressBar();
  }

  private async startImageGeneration(): Promise<void> {
    try {
      // Get MCP theme
      this.updateStatus('Connecting to MCP server...');
      try {
        // Get the full MCP response with learning points
        const fullMcpResponse = await this.mcpConnector.getSummary();
        const themeOnly = await this.mcpConnector.getTheme();

        // Use full response for GameScene (contains learning points)
        this.mcpSummary = fullMcpResponse;
        // Use theme only for image generation
        this.imageGenerator.setMCPSummary(themeOnly);
        this.updateStatus('Theme loaded successfully');
      } catch (error) {
        console.error('Failed to get MCP theme:', error);
        this.mcpSummary = 'THEME: Classical Physics\nSUMMARY: Default physics theme\nMOST_RELEVANT_LEARNING_POINTS: Newton\'s First Law, Conservation of Energy, Gravitational Force, Momentum Transfer, Kinetic Energy';
        this.imageGenerator.setMCPSummary('Classical Physics');
        this.updateStatus('Using default theme');
      }

      await this.delay(500); // Brief pause for better UX

      // Initialize results
      const results: GeneratedImages = {
        enemySprites: [],
        treasureSprites: []
      };

      // Generate tiles
      this.updateStatus('Generating tile sprites...');
      try {
        const tiles = await this.imageGenerator.generateTiles();
        results.tiles = tiles;
        console.log('Generated tiles:', Object.keys(tiles));
        this.incrementProgress();
        this.updateStatus('Tile sprites generated');
      } catch (error) {
        console.error('Failed to generate tiles:', error);
        this.incrementProgress();
      }

      await this.delay(1000);

      // Generate world layout with connected rooms
      this.updateStatus('Generating world layout...');
      try {
        const worldLayout = await this.imageGenerator.generateWorldLayout();
        results.worldLayout = worldLayout;
        console.log('Generated world layout:', worldLayout);
        this.incrementProgress();
        this.updateStatus('World layout generated');
      } catch (error) {
        console.error('Failed to generate world layout:', error);
        this.incrementProgress();
      }

      await this.delay(1000); // Increased delay to avoid rate limits

      // Generate player sprite
      this.updateStatus('Generating player character...');
      try {
        results.playerSprite = await this.imageGenerator.generateImage(
          GAME_PROMPTS.playerSprite,
          '1024x1024'
        );
        console.log('Generated player URL:', results.playerSprite);
        this.incrementProgress();
        this.updateStatus('Player character generated');
      } catch (error) {
        console.error('Failed to generate player sprite:', error);
        this.incrementProgress();
      }

      await this.delay(1000); // Increased delay to avoid rate limits

      // Generate enemy sprites
      const enemyPrompts = [
        GAME_PROMPTS.enemySprites.slime,
        GAME_PROMPTS.enemySprites.goblin
      ];

      for (let i = 0; i < enemyPrompts.length; i++) {
        this.updateStatus(`Generating enemy ${i + 1}/${enemyPrompts.length}...`);
        try {
          const enemyUrl = await this.imageGenerator.generateImage(enemyPrompts[i], '1024x1024');
          results.enemySprites.push(enemyUrl);
          this.incrementProgress();
          this.updateStatus(`Enemy ${i + 1} generated`);
        } catch (error) {
          console.error(`Failed to generate enemy sprite ${i + 1}:`, error);
          this.incrementProgress();
        }
        await this.delay(1000); // Increased delay to avoid rate limits
      }

      // Generate treasure sprites
      const treasurePrompts = [
        GAME_PROMPTS.treasureSprites.chest,
        GAME_PROMPTS.treasureSprites.sword,
        GAME_PROMPTS.treasureSprites.potion
      ];

      for (let i = 0; i < treasurePrompts.length; i++) {
        this.updateStatus(`Generating treasure ${i + 1}/${treasurePrompts.length}...`);
        try {
          const treasureUrl = await this.imageGenerator.generateImage(treasurePrompts[i], '1024x1024');
          results.treasureSprites.push(treasureUrl);
          this.incrementProgress();
          this.updateStatus(`Treasure ${i + 1} generated`);
        } catch (error) {
          console.error(`Failed to generate treasure sprite ${i + 1}:`, error);
          this.incrementProgress();
        }
        await this.delay(1000); // Increased delay to avoid rate limits
      }


      this.generatedImages = results;
      this.updateStatus('All assets generated! Loading game...');

      console.log('Final generated images object:', this.generatedImages);

      // Log individual URLs for easy access
      if (this.generatedImages) {
        console.log('\n=== GENERATED IMAGE URLS ===');
        if (this.generatedImages.mapBackground) {
          console.log('🗺️  Map Background:', this.generatedImages.mapBackground);
        }
        if (this.generatedImages.playerSprite) {
          console.log('🧙  Player Sprite:', this.generatedImages.playerSprite);
        }
        this.generatedImages.enemySprites.forEach((url, index) => {
          console.log(`👹  Enemy ${index + 1}:`, url);
        });
        this.generatedImages.treasureSprites.forEach((url, index) => {
          console.log(`💰  Treasure ${index + 1}:`, url);
        });
        if (this.generatedImages.collisionMap) {
          console.log('⚫  Collision Map:', this.generatedImages.collisionMap);
        }
        console.log('=============================\n');

        // Make images accessible from browser console
        (window as any).gameImages = this.generatedImages;

        // Add helper functions
        (window as any).openImage = (url: string) => window.open(url, '_blank');
        (window as any).openAllImages = () => {
          if (this.generatedImages?.mapBackground) window.open(this.generatedImages.mapBackground, '_blank');
          if (this.generatedImages?.playerSprite) window.open(this.generatedImages.playerSprite, '_blank');
          this.generatedImages?.enemySprites.forEach(url => window.open(url, '_blank'));
          this.generatedImages?.treasureSprites.forEach(url => window.open(url, '_blank'));
          if (this.generatedImages?.collisionMap) window.open(this.generatedImages.collisionMap, '_blank');
        };

        console.log('💡 Access images from console:');
        console.log('   window.gameImages - View all URLs');
        console.log('   openImage(url) - Open specific image');
        console.log('   openAllImages() - Open all images in new tabs');
      }

      await this.delay(1000);

      // Transition to game scene
      this.scene.start('GameScene', {
        generatedImages: this.generatedImages,
        mcpSummary: this.mcpSummary
      });

    } catch (error) {
      console.error('Error during image generation:', error);
      this.updateStatus('Generation failed. Starting with default assets...');

      await this.delay(2000);

      // Start game scene even if generation failed
      this.scene.start('GameScene', {
        generatedImages: null,
        mcpSummary: this.mcpSummary
      });
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}