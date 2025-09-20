import Phaser from 'phaser';
import MCPConnector from '../services/MCPConnector';
import ImageGenerationService, { GeneratedImages } from '../services/ImageGenerationService';

export default class LoadingScene extends Phaser.Scene {
  private mcpConnector: MCPConnector;
  private imageGenerator: ImageGenerationService;
  private progressBar: Phaser.GameObjects.Graphics | null = null;
  private progressText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private currentProgress: number = 0;
  private totalSteps: number = 8; // background, player, 2 enemies, 3 treasures, collision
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
      // Get MCP summary
      this.updateStatus('Connecting to MCP server...');
      try {
        this.mcpSummary = await this.mcpConnector.getSummary();
        this.imageGenerator.setMCPSummary(this.mcpSummary);
        this.updateStatus('Theme loaded successfully');
      } catch (error) {
        console.error('Failed to get MCP summary:', error);
        this.mcpSummary = 'Default fantasy adventure theme';
        this.imageGenerator.setMCPSummary(this.mcpSummary);
        this.updateStatus('Using default theme');
      }

      await this.delay(500); // Brief pause for better UX

      // Initialize results
      const results: GeneratedImages = {
        enemySprites: [],
        treasureSprites: []
      };

      // Generate map background
      this.updateStatus('Generating map background...');
      try {
        results.mapBackground = await this.imageGenerator.generateImage(
          'Top-down view of a mystical forest clearing with ancient trees, stone pathways, and magical elements. Suitable for a 2D game map background, 800x600 dimensions',
          '1024x1024'
        );
        console.log('Generated background URL:', results.mapBackground);
        console.log('Background URL type:', typeof results.mapBackground);
        console.log('Background URL length:', results.mapBackground.length);
        this.incrementProgress();
        this.updateStatus('Map background generated');
      } catch (error) {
        console.error('Failed to generate map background:', error);
        this.incrementProgress();
      }

      await this.delay(1000); // Increased delay to avoid rate limits

      // Generate player sprite
      this.updateStatus('Generating player character...');
      try {
        results.playerSprite = await this.imageGenerator.generateImage(
          'Top-down view of a heroic character, knight or adventurer, centered, 32x32 pixel art style, transparent background, suitable for game sprite',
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
        'Top-down view of a slime creature, gelatinous monster, 32x32 pixel art style, transparent background, suitable for game sprite',
        'Top-down view of a goblin warrior, small green creature with weapon, 32x32 pixel art style, transparent background, suitable for game sprite'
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
        'Top-down view of a wooden treasure chest, ornate design, 32x32 pixel art style, transparent background, suitable for game sprite',
        'Top-down view of a magical sword, glowing blade, 32x32 pixel art style, transparent background, suitable for game sprite',
        'Top-down view of a health potion, red liquid in glass bottle, 32x32 pixel art style, transparent background, suitable for game sprite'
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

      // Generate collision map
      this.updateStatus('Generating collision map...');
      try {
        results.collisionMap = await this.imageGenerator.generateImage(
          'Black and white collision map for the forest clearing, white areas are walkable paths, black areas are obstacles like trees and rocks, top-down view, high contrast',
          '1024x1024'
        );
        this.incrementProgress();
        this.updateStatus('Collision map generated');
      } catch (error) {
        console.error('Failed to generate collision map:', error);
        this.incrementProgress();
      }

      this.generatedImages = results;
      this.updateStatus('All assets generated! Loading game...');

      console.log('Final generated images object:', this.generatedImages);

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