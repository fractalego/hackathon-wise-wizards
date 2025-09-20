import Phaser from 'phaser';
import LoadingScene from './scenes/LoadingScene';
import GameScene from './scenes/GameScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 800,
  height: 600,
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false
    }
  },
  scene: [LoadingScene, GameScene],
  backgroundColor: '#2d2d2d'
};

new Phaser.Game(config);