export interface Position {
  x: number;
  y: number;
}

export interface Area {
  id: string;
  name: string;
  backgroundUrl: string;
  collisionMapUrl: string;  // Grayscale image: black = blocked, white = walkable
  width: number;
  height: number;
  exits: AreaExit[];
  spawnPoints: SpawnPoint[];
  interactables: Interactable[];
  ambientSound?: string;
}

export interface AreaExit {
  id: string;
  position: Position;
  size: { width: number; height: number };
  targetAreaId: string;
  targetSpawnId: string;
  requiresItem?: string;  // Key or special item needed
}

export interface SpawnPoint {
  id: string;
  position: Position;
  type: 'player' | 'enemy' | 'npc' | 'item';
  entityId?: string;  // Which enemy/npc/item to spawn
}

export interface Interactable {
  id: string;
  position: Position;
  hitbox: { width: number; height: number };
  type: 'chest' | 'door' | 'npc' | 'sign' | 'switch';
  requiresItem?: string;
  contents?: string[];  // For chests
  dialog?: string[];    // For NPCs/signs
}

export interface Character {
  id: string;
  name: string;
  position: Position;
  spriteUrl: string;
  health: number;
  maxHealth: number;
  speed: number;
  hitboxRadius: number;  // Circular collision for characters
  state: 'idle' | 'walking' | 'attacking' | 'hurt' | 'dead';
  facing: 'up' | 'down' | 'left' | 'right';
}

export interface Player extends Character {
  stamina: number;
  maxStamina: number;
  inventory: InventoryItem[];
  equippedWeapon?: string;
  abilities: string[];
}

export interface Enemy extends Character {
  aiType: 'patrol' | 'chase' | 'ranged' | 'stationary';
  detectionRange: number;
  attackRange: number;
  attackDamage: number;
  patrolPath?: Position[];
  drops: LootDrop[];
}

export interface NPC extends Character {
  dialog: DialogTree;
  shopItems?: string[];
  questId?: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  type: 'weapon' | 'consumable' | 'key' | 'quest';
  quantity: number;
  iconUrl: string;
  description: string;
  value?: number;  // For weapons
}

export interface LootDrop {
  itemId: string;
  chance: number;  // 0-1
  quantity: number;
}

export interface DialogTree {
  nodes: DialogNode[];
  startNode: string;
}

export interface DialogNode {
  id: string;
  text: string;
  choices?: DialogChoice[];
  nextNode?: string;
  action?: 'give_item' | 'start_quest' | 'open_shop';
  actionData?: any;
}

export interface DialogChoice {
  text: string;
  nextNode: string;
  requiresItem?: string;
  requiresQuest?: string;
}

export interface Quest {
  id: string;
  name: string;
  description: string;
  objectives: QuestObjective[];
  rewards: InventoryItem[];
  unlocks?: string[];  // Area IDs or ability IDs
}

export interface QuestObjective {
  id: string;
  description: string;
  type: 'kill' | 'collect' | 'talk' | 'reach';
  target: string;
  quantity: number;
  completed: boolean;
}

export interface GameState {
  currentAreaId: string;
  player: Player;
  questProgress: Map<string, Quest>;
  globalFlags: Map<string, boolean>;
  defeatedEnemies: string[];  // Track defeated bosses/unique enemies
  openedChests: string[];
  currentDialog?: DialogTree;
}