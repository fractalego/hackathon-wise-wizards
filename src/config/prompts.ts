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

  playerSprite: 'Top-down view of a heroic character, knight or adventurer, centered, 32x32 pixel art style, transparent background, suitable for game sprite.',

  enemySprites: {
    slime: 'Top-down view of a slime creature, gelatinous monster, 32x32 pixel art style, transparent background, suitable for game sprite. Seen from above. Full screen.',
    goblin: 'Top-down view of a goblin warrior, small green creature with weapon, 32x32 pixel art style, transparent background, suitable for game sprite.  Seen from above. Full screen.'
  },

  treasureSprites: {
    chest: 'Top-down view of a wooden treasure chest, ornate design, 32x32 pixel art style, transparent background, suitable for game sprite. Square tile as seen from above. Full screen.',
    sword: 'Top-down view of a magical sword, glowing blade, 32x32 pixel art style, transparent background, suitable for game sprite. Square tile as seen from above. Full screen.',
    potion: 'Top-down view of a health potion, red liquid in glass bottle, 32x32 pixel art style, transparent background, suitable for game sprite. Square tile as seen from above. Full screen.'
  },

  collisionMap: 'Black and white collision map for the forest clearing, white areas are walkable paths, black areas are obstacles like trees and rocks, top-down view, high contrast'
};

export const TILE_PROMPTS = {
  grass: 'Top-down view of grass tile, green grass texture, 32x32 pixel art style. Square tile as seen from above. Full screen.',
  stone_floor: 'Top-down view of stone floor tile, gray stone texture, 32x32 pixel art style. Square tile as seen from above. Full screen.',
  dirt_path: 'Top-down view of dirt path tile, brown dirt texture, 32x32 pixel art style. Square tile as seen from above. Full screen.',
  tree: 'Top-down view of tree tile, large green tree trunk and canopy, 32x32 pixel art style. Square tile as seen from above. Full screen.',
  rock: 'Top-down view of rock tile, gray boulder or large stone, 32x32 pixel art style. Square tile as seen from above. Full screen.',
  water: 'Top-down view of water tile, blue water surface with small ripples, 32x32 pixel art style. Square tile as seen from above. Full screen.',
  wall_stone: 'Top-down view of stone wall tile, thick gray stone wall, 32x32 pixel art style. Square tile as seen from above. Full screen.',
  door: 'Top-down view of wooden door tile, brown wooden door in wall, 32x32 pixel art style. Square tile as seen from above. Full screen.',
  flower: 'Top-down view of flower patch tile, colorful flowers on grass, 32x32 pixel art style. Square tile as seen from above. Full screen.',
  sand: 'Top-down view of sand tile, yellow sand texture, 32x32 pixel art style. Square tile as seen from above. Full screen.'
};

export const SINGLE_ASSET_PROMPTS = {
  player: 'Top-down view of a heroic character, knight or adventurer, centered, 32x32 pixel art style. Not isometric! Just a square tile as seen from above. Full screen.',
  enemy: 'Top-down view of a fantasy monster or creature, 32x32 pixel art style. Not isometric! Just a square tile as seen from above. Full screen.',
  treasure: 'Top-down view of a treasure or magical item, 32x32 pixel art style. Not isometric! Just a square tile as seen from above. Full screen.',
  map: 'Top-down view of a game world area, fantasy environment, suitable for 2D game background'
};

export const ROOM_LAYOUT_PROMPT = `Generate a 20x15 tile-based room layout for a fantasy game. Use these tile symbols:

{{tileSymbols}}

And these entity symbols:
P = Player spawn point (place 1)
E = Enemy spawn point (place 2-4 enemies strategically)

Create an interesting room with:
- Walls around the edges (#)
- Some walkable areas (., +, =, s)
- Strategic obstacles (T, R, W)
- A door (D) for entry/exit
- Some decorative elements (F)
- One player spawn point (P) in a safe starting area
- 2-4 enemy spawn points (E) placed strategically around the room

Return ONLY a 20x15 grid of symbols, no explanations. Each row should be exactly 20 characters.

Example format:
####################
#P.................#
#..T.......R......E#
#..................#
#........E.........#
etc.`;

export function createThemePrompt(basePrompt: string, theme: string): string {
  const themeContext = theme
    ? `Based on this theme: "${theme}"`
    : "In a classical physics-inspired fantasy settings";

  return `${themeContext}. ${basePrompt}. Digital art style, game asset, clean background, high quality, detailed. You are given a heatmap of where the character cannot move. Please use the heatmap to generate a relevant background image`;
}

// MCP Content Processing Prompts
export const MCP_PROMPTS = {
  extractThemeInfo: (webpageContent: string) => `Analyze the following webpage content and extract exactly these three elements:

THEME: [A single word or short phrase describing the main theme/topic]
SUMMARY: [2-3 sentences summarizing the key content]
MOST_RELEVANT_LEARNING_POINTS: [3-5 key learning points separated by commas]

Webpage content:
${webpageContent}

Format your response exactly as shown above with those labels.`
};

// Wizard Question Generation Prompts
export const WIZARD_PROMPTS = {
  generateQuestion: (correctAnswer: string, roomId: string, webpageContent: string) =>
    `Based on the following educational content, generate a specific, detailed question where "${correctAnswer}" is the correct answer. This question is for room "${roomId}" in a learning game. The question should be directly derived from the content below and test deep understanding of the specific material, not just general knowledge. Reference specific details, examples, or concepts from the text. Keep it concise (1-2 sentences) but make it content-specific.

Educational content:
${webpageContent}

Generate a question that requires understanding of the specific content above, where "${correctAnswer}" is the correct answer.`,

  generateExplanation: (correctAnswer: string, webpageContent: string) =>
    `Based on the following educational content, provide a detailed explanation of "${correctAnswer}". Use specific information, examples, and details from the content below to create an educational explanation (2-3 sentences). Quote or reference specific parts of the content when possible:

${webpageContent}`
};

// Emoji Selection Prompts
export const EMOJI_PROMPTS = {
  selectGameEmojis: (theme: string) => `Based on the theme "${theme}", select creative, thematic, and sometimes humorous emojis for a 2D educational game. Be inventive and match the specific subject matter! Make enemies relate to common challenges or misconceptions in that field. Add personality and comedy where appropriate.

IMPORTANT: Respond with ONLY single emoji characters, no explanations or descriptions. Format exactly like this:

PLAYER: 🧑‍🔬
ENEMY1: 🌀
ENEMY2: 📉
TREASURE: 🔬
WALL: ⚫
TREE: 📊
ROCK: 🪨
WATER: 🌊
FLOOR: 📐
SAND: 🟫
STONE: ⬜
PATH: 🟦
DOOR: 🚀
DECORATION: ✨

DO NOT include any text explanations, parentheses, or descriptions. Just the emoji character after the colon.

Select emojis that represent:
PLAYER: [student/learner/scientist in this field]
ENEMY1: [thematic challenge/confusion/mistake students face]
ENEMY2: [different thematic obstacle/misconception]
TREASURE: [valuable knowledge/discovery in this field]

OBSTACLES (non-walkable barriers):
WALL: [solid barriers/boundaries that block progress in this field]
TREE: [large obstacles/complex topics that block movement]
ROCK: [immovable principles/hard concepts that block passage]
WATER: [flowing barriers/concepts that can't be crossed]

WALKABLE SURFACES (actual floor/ground types only):
FLOOR: [primary walking surface - concrete, tiles, ground, etc.]
SAND: [secondary walkable surface - dirt, sand, grass, etc.]
STONE: [hard walkable surface - stone, metal, pavement, etc.]
PATH: [walkable pathway - roads, trails, corridors, etc.]

FUNCTIONAL ELEMENTS:
DOOR: [transitions/gateways to new concepts]
DECORATION: [small decorative elements that don't block movement]

Be creative, thematic, and humorous while keeping emojis visually distinct. NO TEXT EXPLANATIONS.`
};
