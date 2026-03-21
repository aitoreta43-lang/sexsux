import { eq, desc, and, gte, lte, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { 
  InsertUser, 
  users,
  gameRounds,
  bets,
  deposits,
  withdrawals,
  walletAddresses,
  gameConfig,
  notifications,
  platformStats,
  transactionLogs
} from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// ============ GAME OPERATIONS ============

export async function getOrCreateGameConfig() {
  const db = await getDb();
  if (!db) return null;
  
  let config = await db.select().from(gameConfig).limit(1);
  if (config.length === 0) {
    await db.insert(gameConfig).values({});
    config = await db.select().from(gameConfig).limit(1);
  }
  return config[0];
}

export async function updateGameConfig(updates: Partial<typeof gameConfig.$inferInsert>) {
  const db = await getDb();
  if (!db) return null;
  
  const result = await db.update(gameConfig).set(updates).where(eq(gameConfig.id, 1));
  return result;
}

export async function createGameRound(roundNumber: number) {
  const db = await getDb();
  if (!db) return null;
  
  const result = await db.insert(gameRounds).values({
    roundNumber,
    result: "red", // placeholder, will be updated
    status: "active",
  });
  
  return result;
}

export async function getLatestGameRound() {
  const db = await getDb();
  if (!db) return null;
  
  const result = await db.select()
    .from(gameRounds)
    .orderBy(desc(gameRounds.roundNumber))
    .limit(1);
  
  return result.length > 0 ? result[0] : null;
}

export async function getGameRoundById(id: number) {
  const db = await getDb();
  if (!db) return null;
  
  const result = await db.select()
    .from(gameRounds)
    .where(eq(gameRounds.id, id))
    .limit(1);
  
  return result.length > 0 ? result[0] : null;
}

export async function settleGameRound(
  roundId: number,
  result: "red" | "green" | "violet",
  resultNumber: number
) {
  const db = await getDb();
  if (!db) return null;
  
  // Get all bets for this round
  const roundBets = await db.select()
    .from(bets)
    .where(eq(bets.roundId, roundId));
  
  // Calculate winners
  const winners = roundBets.filter(bet => bet.prediction === result);
  const losers = roundBets.filter(bet => bet.prediction !== result);
  
  // Calculate total pool
  const totalPool = roundBets.reduce((sum, bet) => sum + parseFloat(bet.amountUsd.toString()), 0);
  
  // Get game config for house edge
  const config = await getOrCreateGameConfig();
  const houseEdgePercent = parseFloat(config?.houseEdgePercent.toString() || "10");
  const houseEarnings = totalPool * (houseEdgePercent / 100);
  const winnerPool = totalPool - houseEarnings;
  
  // Distribute to winners
  let winnerPayout = 0;
  if (winners.length > 0) {
    winnerPayout = winnerPool / winners.length;
  }
  
  // Update bets and user balances
  for (const bet of winners) {
    await db.update(bets)
      .set({
        isWinner: true,
        status: "won",
        actualWinnings: winnerPayout.toString(),
        settledAt: new Date(),
      })
      .where(eq(bets.id, bet.id));
    
    // Update user balance and stats
    const user = await getUserById(bet.userId);
    if (user) {
      const newBalance = parseFloat(user.balanceUsd.toString()) + winnerPayout;
      const newWinnings = parseFloat(user.totalWinnings.toString()) + winnerPayout;
      
      await db.update(users)
        .set({
          balanceUsd: newBalance.toString(),
          totalWinnings: newWinnings.toString(),
        })
        .where(eq(users.id, bet.userId));
    }
  }
  
  for (const bet of losers) {
    await db.update(bets)
      .set({
        isWinner: false,
        status: "lost",
        settledAt: new Date(),
      })
      .where(eq(bets.id, bet.id));
    
    // Update user loss stats
    const user = await getUserById(bet.userId);
    if (user) {
      const newLosses = parseFloat(user.totalLosses.toString()) + parseFloat(bet.amountUsd.toString());
      
      await db.update(users)
        .set({
          totalLosses: newLosses.toString(),
        })
        .where(eq(users.id, bet.userId));
    }
  }
  
  // Update game round
  await db.update(gameRounds)
    .set({
      result,
      resultNumber,
      totalPool: totalPool.toString(),
      houseEarnings: houseEarnings.toString(),
      winnerCount: winners.length,
      winnerPayout: winnerPayout.toString(),
      status: "settled",
      endedAt: new Date(),
      settledAt: new Date(),
    })
    .where(eq(gameRounds.id, roundId));
}

// ============ BET OPERATIONS ============

export async function placeBet(
  userId: number,
  roundId: number,
  prediction: "red" | "green" | "violet",
  amountUsd: number,
  multiplier: number
) {
  const db = await getDb();
  if (!db) return null;
  
  const potentialWinnings = amountUsd * parseFloat(multiplier.toString());
  
  const result = await db.insert(bets).values({
    userId,
    roundId,
    prediction,
    amountUsd: amountUsd.toString(),
    multiplier: multiplier.toString(),
    potentialWinnings: potentialWinnings.toString(),
  });
  
  // Deduct from user balance
  const user = await getUserById(userId);
  if (user) {
    const newBalance = parseFloat(user.balanceUsd.toString()) - amountUsd;
    await db.update(users)
      .set({ balanceUsd: newBalance.toString() })
      .where(eq(users.id, userId));
  }
  
  return result;
}

export async function getUserBets(userId: number, limit: number = 50) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select()
    .from(bets)
    .where(eq(bets.userId, userId))
    .orderBy(desc(bets.createdAt))
    .limit(limit);
}

// ============ WALLET OPERATIONS ============

export async function getOrCreateWalletAddress(
  userId: number,
  cryptoType: "USDT" | "BTC",
  address: string,
  network: string
) {
  const db = await getDb();
  if (!db) return null;
  
  let walletAddr = await db.select()
    .from(walletAddresses)
    .where(and(
      eq(walletAddresses.userId, userId),
      eq(walletAddresses.cryptoType, cryptoType)
    ))
    .limit(1);
  
  if (walletAddr.length === 0) {
    await db.insert(walletAddresses).values({
      userId,
      cryptoType,
      address,
      network,
    });
    
    walletAddr = await db.select()
      .from(walletAddresses)
      .where(and(
        eq(walletAddresses.userId, userId),
        eq(walletAddresses.cryptoType, cryptoType)
      ))
      .limit(1);
  }
  
  return walletAddr[0];
}

export async function getUserWalletAddresses(userId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select()
    .from(walletAddresses)
    .where(eq(walletAddresses.userId, userId));
}

// ============ DEPOSIT OPERATIONS ============

export async function createDeposit(
  userId: number,
  cryptoType: "USDT" | "BTC",
  amountCrypto: number,
  amountUsd: number,
  exchangeRate: number,
  toAddress: string,
  fromAddress?: string,
  transactionHash?: string
) {
  const db = await getDb();
  if (!db) return null;
  
  const result = await db.insert(deposits).values({
    userId,
    cryptoType,
    amountCrypto: amountCrypto.toString(),
    amountUsd: amountUsd.toString(),
    exchangeRate: exchangeRate.toString(),
    toAddress,
    fromAddress,
    transactionHash,
    status: "pending",
  });
  
  return result;
}

export async function confirmDeposit(depositId: number, confirmations: number = 6) {
  const db = await getDb();
  if (!db) return null;
  
  const deposit = await db.select()
    .from(deposits)
    .where(eq(deposits.id, depositId))
    .limit(1);
  
  if (deposit.length === 0) return null;
  
  const dep = deposit[0];
  
  // Update deposit status
  await db.update(deposits)
    .set({
      status: "confirmed",
      confirmations,
      confirmedAt: new Date(),
    })
    .where(eq(deposits.id, depositId));
  
  // Credit user balance
  const user = await getUserById(dep.userId);
  if (user) {
    const newBalance = parseFloat(user.balanceUsd.toString()) + parseFloat(dep.amountUsd.toString());
    const newDeposited = parseFloat(user.totalDeposited.toString()) + parseFloat(dep.amountUsd.toString());
    
    await db.update(users)
      .set({
        balanceUsd: newBalance.toString(),
        totalDeposited: newDeposited.toString(),
      })
      .where(eq(users.id, dep.userId));
  }
}

export async function getUserDeposits(userId: number, limit: number = 50) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select()
    .from(deposits)
    .where(eq(deposits.userId, userId))
    .orderBy(desc(deposits.createdAt))
    .limit(limit);
}

export async function getPendingDeposits(limit: number = 100) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select()
    .from(deposits)
    .where(eq(deposits.status, "pending"))
    .orderBy(desc(deposits.createdAt))
    .limit(limit);
}

// ============ WITHDRAWAL OPERATIONS ============

export async function createWithdrawalRequest(
  userId: number,
  cryptoType: "USDT" | "BTC",
  amountCrypto: number,
  amountUsd: number,
  exchangeRate: number,
  toAddress: string
) {
  const db = await getDb();
  if (!db) return null;
  
  // Check user balance
  const user = await getUserById(userId);
  if (!user || parseFloat(user.balanceUsd.toString()) < amountUsd) {
    throw new Error("Insufficient balance");
  }
  
  // Deduct from balance (hold for pending withdrawal)
  const newBalance = parseFloat(user.balanceUsd.toString()) - amountUsd;
  await db.update(users)
    .set({ balanceUsd: newBalance.toString() })
    .where(eq(users.id, userId));
  
  const result = await db.insert(withdrawals).values({
    userId,
    cryptoType,
    amountCrypto: amountCrypto.toString(),
    amountUsd: amountUsd.toString(),
    exchangeRate: exchangeRate.toString(),
    toAddress,
    status: "pending",
  });
  
  return result;
}

export async function approveWithdrawal(withdrawalId: number, adminId: number) {
  const db = await getDb();
  if (!db) return null;
  
  await db.update(withdrawals)
    .set({
      status: "approved",
      approvedBy: adminId,
      approvedAt: new Date(),
    })
    .where(eq(withdrawals.id, withdrawalId));
}

export async function rejectWithdrawal(withdrawalId: number, adminId: number, reason: string) {
  const db = await getDb();
  if (!db) return null;
  
  const withdrawal = await db.select()
    .from(withdrawals)
    .where(eq(withdrawals.id, withdrawalId))
    .limit(1);
  
  if (withdrawal.length === 0) return null;
  
  const wd = withdrawal[0];
  
  // Refund balance to user
  const user = await getUserById(wd.userId);
  if (user) {
    const newBalance = parseFloat(user.balanceUsd.toString()) + parseFloat(wd.amountUsd.toString());
    await db.update(users)
      .set({ balanceUsd: newBalance.toString() })
      .where(eq(users.id, wd.userId));
  }
  
  await db.update(withdrawals)
    .set({
      status: "rejected",
      approvedBy: adminId,
      rejectionReason: reason,
      approvedAt: new Date(),
    })
    .where(eq(withdrawals.id, withdrawalId));
}

export async function completeWithdrawal(withdrawalId: number, transactionHash: string) {
  const db = await getDb();
  if (!db) return null;
  
  const withdrawal = await db.select()
    .from(withdrawals)
    .where(eq(withdrawals.id, withdrawalId))
    .limit(1);
  
  if (withdrawal.length === 0) return null;
  
  const wd = withdrawal[0];
  
  // Update user total withdrawn
  const user = await getUserById(wd.userId);
  if (user) {
    const newWithdrawn = parseFloat(user.totalWithdrawn.toString()) + parseFloat(wd.amountUsd.toString());
    await db.update(users)
      .set({ totalWithdrawn: newWithdrawn.toString() })
      .where(eq(users.id, wd.userId));
  }
  
  await db.update(withdrawals)
    .set({
      status: "completed",
      transactionHash,
      completedAt: new Date(),
    })
    .where(eq(withdrawals.id, withdrawalId));
}

export async function getUserWithdrawals(userId: number, limit: number = 50) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select()
    .from(withdrawals)
    .where(eq(withdrawals.userId, userId))
    .orderBy(desc(withdrawals.createdAt))
    .limit(limit);
}

export async function getPendingWithdrawals(limit: number = 100) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select()
    .from(withdrawals)
    .where(eq(withdrawals.status, "pending"))
    .orderBy(desc(withdrawals.createdAt))
    .limit(limit);
}

// ============ NOTIFICATION OPERATIONS ============

export async function createNotification(
  userId: number,
  type: string,
  title: string,
  message: string,
  relatedEntityType?: string,
  relatedEntityId?: number
) {
  const db = await getDb();
  if (!db) return null;
  
  return db.insert(notifications).values({
    userId,
    type,
    title,
    message,
    relatedEntityType,
    relatedEntityId,
  });
}

export async function getUserNotifications(userId: number, limit: number = 50) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

export async function markNotificationAsRead(notificationId: number) {
  const db = await getDb();
  if (!db) return null;
  
  return db.update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(eq(notifications.id, notificationId));
}

// ============ ADMIN OPERATIONS ============

export async function getAllUsers(limit: number = 100, offset: number = 0) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select()
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(limit)
    .offset(offset);
}

export async function suspendUser(userId: number) {
  const db = await getDb();
  if (!db) return null;
  
  return db.update(users)
    .set({ isSuspended: true })
    .where(eq(users.id, userId));
}

export async function unsuspendUser(userId: number) {
  const db = await getDb();
  if (!db) return null;
  
  return db.update(users)
    .set({ isSuspended: false })
    .where(eq(users.id, userId));
}

export async function logTransaction(
  action: string,
  entityType: string,
  entityId: number,
  userId?: number,
  adminId?: number,
  details?: Record<string, unknown>,
  notes?: string
) {
  const db = await getDb();
  if (!db) return null;
  
  return db.insert(transactionLogs).values({
    action,
    entityType,
    entityId,
    userId,
    adminId,
    details,
    notes,
  });
}

export async function getPlatformStats() {
  const db = await getDb();
  if (!db) return null;
  
  const result = await db.select()
    .from(platformStats)
    .orderBy(desc(platformStats.recordedAt))
    .limit(1);
  
  return result.length > 0 ? result[0] : null;
}

export async function updatePlatformStats(stats: Partial<typeof platformStats.$inferInsert>) {
  const db = await getDb();
  if (!db) return null;
  
  return db.insert(platformStats).values(stats);
}
