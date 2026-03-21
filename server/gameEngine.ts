import {
  getOrCreateGameConfig,
  createGameRound,
  getLatestGameRound,
  settleGameRound,
  getGameRoundById,
  updatePlatformStats,
  getAllUsers,
} from "./db";

/**
 * Game Engine Service
 * Manages 1-minute game rounds, result generation, and payout settlement
 */

let gameLoopInterval: NodeJS.Timeout | null = null;
let currentRoundNumber = 0;
let isGameRunning = false;

/**
 * Generate a random game result (red, green, or violet)
 * Also generates a result number (0-99) for additional randomness
 */
function generateGameResult(): { result: "red" | "green" | "violet"; resultNumber: number } {
  const resultNumber = Math.floor(Math.random() * 100);
  
  // Weighted distribution: Red 45%, Green 45%, Violet 10%
  if (resultNumber < 45) {
    return { result: "red", resultNumber };
  } else if (resultNumber < 90) {
    return { result: "green", resultNumber };
  } else {
    return { result: "violet", resultNumber };
  }
}

/**
 * Start a new game round
 */
async function startNewRound() {
  try {
    const config = await getOrCreateGameConfig();
    if (!config || !config.isGameActive) {
      console.log("[Game Engine] Game is not active, skipping round");
      return;
    }

    currentRoundNumber++;
    const round = await createGameRound(currentRoundNumber);
    console.log(`[Game Engine] Started round #${currentRoundNumber}`);
    
    // Schedule settlement after round duration
    setTimeout(() => settleRound(), config.roundDurationSeconds * 1000);
  } catch (error) {
    console.error("[Game Engine] Error starting round:", error);
  }
}

/**
 * Settle the current game round
 */
async function settleRound() {
  try {
    const latestRound = await getLatestGameRound();
    if (!latestRound || latestRound.status === "settled") {
      console.log("[Game Engine] No active round to settle");
      return;
    }

    // Generate result
    const { result, resultNumber } = generateGameResult();
    console.log(`[Game Engine] Round #${latestRound.roundNumber} result: ${result} (${resultNumber})`);

    // Settle the round
    await settleGameRound(latestRound.id, result, resultNumber);
    console.log(`[Game Engine] Round #${latestRound.roundNumber} settled`);

    // Update platform stats
    await updatePlatformStats({
      totalRoundsCompleted: currentRoundNumber,
    });

    // Start next round immediately
    startNewRound();
  } catch (error) {
    console.error("[Game Engine] Error settling round:", error);
    // Try to start next round anyway
    startNewRound();
  }
}

/**
 * Initialize the game engine
 * Starts the 1-minute game loop
 */
export async function initializeGameEngine() {
  if (isGameRunning) {
    console.log("[Game Engine] Already running");
    return;
  }

  try {
    const config = await getOrCreateGameConfig();
    if (!config) {
      console.error("[Game Engine] Failed to get game config");
      return;
    }

    console.log("[Game Engine] Initializing with config:", {
      houseEdge: config.houseEdgePercent,
      minBet: config.minimumBet,
      maxBet: config.maximumBet,
      roundDuration: config.roundDurationSeconds,
      isActive: config.isGameActive,
    });

    isGameRunning = true;

    // Start first round immediately
    await startNewRound();

    // Schedule subsequent rounds (though they're scheduled within settleRound)
    console.log("[Game Engine] Game engine started successfully");
  } catch (error) {
    console.error("[Game Engine] Failed to initialize:", error);
    isGameRunning = false;
  }
}

/**
 * Stop the game engine
 */
export function stopGameEngine() {
  if (gameLoopInterval) {
    clearInterval(gameLoopInterval);
    gameLoopInterval = null;
  }
  isGameRunning = false;
  console.log("[Game Engine] Game engine stopped");
}

/**
 * Check if game engine is running
 */
export function isGameEngineRunning(): boolean {
  return isGameRunning;
}

/**
 * Get current round number
 */
export function getCurrentRoundNumber(): number {
  return currentRoundNumber;
}

/**
 * Get current game status
 */
export async function getGameStatus() {
  const latestRound = await getLatestGameRound();
  const config = await getOrCreateGameConfig();

  return {
    isRunning: isGameRunning,
    currentRoundNumber,
    latestRound,
    config: {
      houseEdgePercent: config?.houseEdgePercent,
      minimumBet: config?.minimumBet,
      maximumBet: config?.maximumBet,
      redMultiplier: config?.redMultiplier,
      greenMultiplier: config?.greenMultiplier,
      violetMultiplier: config?.violetMultiplier,
      roundDurationSeconds: config?.roundDurationSeconds,
      isGameActive: config?.isGameActive,
      maintenanceMode: config?.maintenanceMode,
    },
  };
}

/**
 * Calculate payout for a winning bet
 */
export function calculatePayout(betAmount: number, multiplier: number): number {
  return betAmount * parseFloat(multiplier.toString());
}

/**
 * Validate a bet amount against game config
 */
export async function validateBetAmount(amount: number): Promise<{ valid: boolean; error?: string }> {
  const config = await getOrCreateGameConfig();
  if (!config) {
    return { valid: false, error: "Game configuration not found" };
  }

  const minBet = parseFloat(config.minimumBet.toString());
  const maxBet = parseFloat(config.maximumBet.toString());

  if (amount < minBet) {
    return { valid: false, error: `Minimum bet is ${minBet} USD` };
  }

  if (amount > maxBet) {
    return { valid: false, error: `Maximum bet is ${maxBet} USD` };
  }

  return { valid: true };
}

/**
 * Get multiplier for a prediction
 */
export async function getMultiplier(prediction: "red" | "green" | "violet"): Promise<number> {
  const config = await getOrCreateGameConfig();
  if (!config) return 1.9;

  switch (prediction) {
    case "red":
      return parseFloat(config.redMultiplier.toString());
    case "green":
      return parseFloat(config.greenMultiplier.toString());
    case "violet":
      return parseFloat(config.violetMultiplier.toString());
    default:
      return 1.9;
  }
}
