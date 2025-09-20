export interface GamePrompts {
  mapBackground: string;
  playerSprite: string;
  enemySprites: {
    slime: string;
    goblin: string;
  };
  treasureSprites: {
    chest: string;
    sword: string;
    potion: string;
  };
  collisionMap: string;
}

export const GAME_PROMPTS: GamePrompts = {
  mapBackground: 'Top-down view of a mystical forest clearing with ancient trees, stone pathways, and magical elements. Suitable for a 2D game map background, 800x600 dimensions',

  playerSprite: 'Top-down view of a heroic character, knight or adventurer, centered, 32x32 pixel art style, transparent background, suitable for game sprite, the background MUST BE WHITE, Generate only the main object, nothing else',

  enemySprites: {
    slime: 'Top-down view of a slime creature, gelatinous monster, 32x32 pixel art style, transparent background, suitable for game sprite, the background MUST BE WHITE, Generate only the main object, nothing else',
    goblin: 'Top-down view of a goblin warrior, small green creature with weapon, 32x32 pixel art style, transparent background, suitable for game sprite, the background MUST BE WHITE, Generate only the main object, nothing else'
  },

  treasureSprites: {
    chest: 'Top-down view of a wooden treasure chest, ornate design, 32x32 pixel art style, transparent background, suitable for game sprite, the background MUST BE WHITE, Generate only the main object, nothing else',
    sword: 'Top-down view of a magical sword, glowing blade, 32x32 pixel art style, transparent background, suitable for game sprite, the background MUST BE WHITE, Generate only the main object, nothing else',
    potion: 'Top-down view of a health potion, red liquid in glass bottle, 32x32 pixel art style, transparent background, suitable for game sprite, the background MUST BE WHITE, Generate only the main object, nothing else'
  },

  collisionMap: 'Black and white collision map for the forest clearing, white areas are walkable paths, black areas are obstacles like trees and rocks, top-down view, high contrast'
};

export const SINGLE_ASSET_PROMPTS = {
  player: 'Top-down view of a heroic character, knight or adventurer, centered, 32x32 pixel art style, transparent background, the background MUST BE WHITE, Generate only the main object, nothing else',
  enemy: 'Top-down view of a fantasy monster or creature, 32x32 pixel art style, transparent background, the background MUST BE WHITE, Generate only the main object, nothing else',
  treasure: 'Top-down view of a treasure or magical item, 32x32 pixel art style, transparent background, the background MUST BE WHITE, Generate only the main object, nothing else',
  map: 'Top-down view of a game world area, fantasy environment, suitable for 2D game background'
};

export function createThemePrompt(basePrompt: string, mcpSummary: string): string {
  const themeContext = mcpSummary
    ? `Based on this theme: "${mcpSummary.substring(0, 200)}..."`
    : "In a classical physics-inspired fantasy settings";

  return `${themeContext}. ${basePrompt}. Digital art style, game asset, clean background, high quality, detailed. You are given a heatmap of where the character cannot move. Please use the heatmap to generate a relevant background image`;
}
