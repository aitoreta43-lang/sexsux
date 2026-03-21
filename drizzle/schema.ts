import { 
  int, 
  mysqlEnum, 
  mysqlTable, 
  text, 
  timestamp, 
  varchar,
  decimal,
  boolean,
  bigint,
  json
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow with role-based access control.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }).unique(),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  balanceUsd: decimal("balanceUsd", { precision: 18, scale: 8 }).default("0").notNull(),
  totalDeposited: decimal("totalDeposited", { precision: 18, scale: 8 }).default("0").notNull(),
  totalWithdrawn: decimal("totalWithdrawn", { precision: 18, scale: 8 }).default("0").notNull(),
  totalWinnings: decimal("totalWinnings", { precision: 18, scale: 8 }).default("0").notNull(),
  totalLosses: decimal("totalLosses", { precision: 18, scale: 8 }).default("0").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  isSuspended: boolean("isSuspended").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * User wallet addresses for deposits (USDT and BTC)
 */
export const walletAddresses = mysqlTable("walletAddresses", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  cryptoType: mysqlEnum("cryptoType", ["USDT", "BTC"]).notNull(),
  address: varchar("address", { length: 255 }).notNull().unique(),
  network: varchar("network", { length: 50 }).notNull(), // "ethereum", "polygon", "bitcoin", etc.
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type WalletAddress = typeof walletAddresses.$inferSelect;
export type InsertWalletAddress = typeof walletAddresses.$inferInsert;

/**
 * Deposit transactions
 */
export const deposits = mysqlTable("deposits", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  cryptoType: mysqlEnum("cryptoType", ["USDT", "BTC"]).notNull(),
  amountCrypto: decimal("amountCrypto", { precision: 18, scale: 8 }).notNull(),
  amountUsd: decimal("amountUsd", { precision: 18, scale: 8 }).notNull(),
  exchangeRate: decimal("exchangeRate", { precision: 18, scale: 8 }).notNull(),
  transactionHash: varchar("transactionHash", { length: 255 }).unique(),
  fromAddress: varchar("fromAddress", { length: 255 }),
  toAddress: varchar("toAddress", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["pending", "confirmed", "failed"]).default("pending").notNull(),
  confirmations: int("confirmations").default(0).notNull(),
  requiredConfirmations: int("requiredConfirmations").default(6).notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  confirmedAt: timestamp("confirmedAt"),
});

export type Deposit = typeof deposits.$inferSelect;
export type InsertDeposit = typeof deposits.$inferInsert;

/**
 * Withdrawal requests and transactions
 */
export const withdrawals = mysqlTable("withdrawals", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  cryptoType: mysqlEnum("cryptoType", ["USDT", "BTC"]).notNull(),
  amountCrypto: decimal("amountCrypto", { precision: 18, scale: 8 }).notNull(),
  amountUsd: decimal("amountUsd", { precision: 18, scale: 8 }).notNull(),
  exchangeRate: decimal("exchangeRate", { precision: 18, scale: 8 }).notNull(),
  toAddress: varchar("toAddress", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected", "processing", "completed", "failed"]).default("pending").notNull(),
  transactionHash: varchar("transactionHash", { length: 255 }).unique(),
  approvedBy: int("approvedBy"), // admin user id
  rejectionReason: text("rejectionReason"),
  networkFee: decimal("networkFee", { precision: 18, scale: 8 }).default("0"),
  platformFee: decimal("platformFee", { precision: 18, scale: 8 }).default("0"),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  approvedAt: timestamp("approvedAt"),
  processedAt: timestamp("processedAt"),
  completedAt: timestamp("completedAt"),
});

export type Withdrawal = typeof withdrawals.$inferSelect;
export type InsertWithdrawal = typeof withdrawals.$inferInsert;

/**
 * Game rounds - one round per minute
 */
export const gameRounds = mysqlTable("gameRounds", {
  id: int("id").autoincrement().primaryKey(),
  roundNumber: bigint("roundNumber", { mode: "number" }).notNull().unique(),
  result: mysqlEnum("result", ["red", "green", "violet"]).notNull(),
  resultNumber: int("resultNumber"), // 0-99 for additional randomness
  totalPool: decimal("totalPool", { precision: 18, scale: 8 }).default("0").notNull(),
  houseEarnings: decimal("houseEarnings", { precision: 18, scale: 8 }).default("0").notNull(),
  winnerCount: int("winnerCount").default(0).notNull(),
  winnerPayout: decimal("winnerPayout", { precision: 18, scale: 8 }).default("0").notNull(),
  status: mysqlEnum("status", ["active", "closed", "settled"]).default("active").notNull(),
  startedAt: timestamp("startedAt").defaultNow().notNull(),
  endedAt: timestamp("endedAt"),
  settledAt: timestamp("settledAt"),
});

export type GameRound = typeof gameRounds.$inferSelect;
export type InsertGameRound = typeof gameRounds.$inferInsert;

/**
 * User bets on game rounds
 */
export const bets = mysqlTable("bets", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  roundId: int("roundId").notNull(),
  prediction: mysqlEnum("prediction", ["red", "green", "violet"]).notNull(),
  amountUsd: decimal("amountUsd", { precision: 18, scale: 8 }).notNull(),
  multiplier: decimal("multiplier", { precision: 8, scale: 2 }).notNull(),
  potentialWinnings: decimal("potentialWinnings", { precision: 18, scale: 8 }).notNull(),
  isWinner: boolean("isWinner").default(false).notNull(),
  actualWinnings: decimal("actualWinnings", { precision: 18, scale: 8 }).default("0"),
  status: mysqlEnum("status", ["pending", "won", "lost"]).default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  settledAt: timestamp("settledAt"),
});

export type Bet = typeof bets.$inferSelect;
export type InsertBet = typeof bets.$inferInsert;

/**
 * Game configuration (admin settings)
 */
export const gameConfig = mysqlTable("gameConfig", {
  id: int("id").autoincrement().primaryKey(),
  houseEdgePercent: decimal("houseEdgePercent", { precision: 5, scale: 2 }).default("10").notNull(),
  minimumBet: decimal("minimumBet", { precision: 18, scale: 8 }).default("1").notNull(),
  maximumBet: decimal("maximumBet", { precision: 18, scale: 8 }).default("10000").notNull(),
  redMultiplier: decimal("redMultiplier", { precision: 8, scale: 2 }).default("1.9").notNull(),
  greenMultiplier: decimal("greenMultiplier", { precision: 8, scale: 2 }).default("1.9").notNull(),
  violetMultiplier: decimal("violetMultiplier", { precision: 8, scale: 2 }).default("8.0").notNull(),
  roundDurationSeconds: int("roundDurationSeconds").default(60).notNull(),
  isGameActive: boolean("isGameActive").default(true).notNull(),
  maintenanceMode: boolean("maintenanceMode").default(false).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type GameConfig = typeof gameConfig.$inferSelect;
export type InsertGameConfig = typeof gameConfig.$inferInsert;

/**
 * Deposit addresses managed by admin
 */
export const depositAddresses = mysqlTable("depositAddresses", {
  id: int("id").autoincrement().primaryKey(),
  cryptoType: mysqlEnum("cryptoType", ["USDT", "BTC"]).notNull(),
  network: varchar("network", { length: 50 }).notNull(),
  address: varchar("address", { length: 255 }).notNull().unique(),
  privateKeyEncrypted: text("privateKeyEncrypted"), // encrypted for security
  publicKey: text("publicKey"),
  isActive: boolean("isActive").default(true).notNull(),
  label: varchar("label", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type DepositAddress = typeof depositAddresses.$inferSelect;
export type InsertDepositAddress = typeof depositAddresses.$inferInsert;

/**
 * Admin transaction logs for audit trail
 */
export const transactionLogs = mysqlTable("transactionLogs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  adminId: int("adminId"),
  action: varchar("action", { length: 100 }).notNull(), // "deposit_approved", "withdrawal_rejected", etc.
  entityType: varchar("entityType", { length: 50 }).notNull(), // "deposit", "withdrawal", "bet", "user"
  entityId: int("entityId").notNull(),
  details: json("details"),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type TransactionLog = typeof transactionLogs.$inferSelect;
export type InsertTransactionLog = typeof transactionLogs.$inferInsert;

/**
 * Platform statistics and analytics
 */
export const platformStats = mysqlTable("platformStats", {
  id: int("id").autoincrement().primaryKey(),
  totalUsersCount: int("totalUsersCount").default(0).notNull(),
  activeUsersCount: int("activeUsersCount").default(0).notNull(),
  totalDepositsUsd: decimal("totalDepositsUsd", { precision: 18, scale: 8 }).default("0").notNull(),
  totalWithdrawalsUsd: decimal("totalWithdrawalsUsd", { precision: 18, scale: 8 }).default("0").notNull(),
  totalBetsUsd: decimal("totalBetsUsd", { precision: 18, scale: 8 }).default("0").notNull(),
  totalPayoutsUsd: decimal("totalPayoutsUsd", { precision: 18, scale: 8 }).default("0").notNull(),
  platformBalanceUsd: decimal("platformBalanceUsd", { precision: 18, scale: 8 }).default("0").notNull(),
  totalRoundsCompleted: bigint("totalRoundsCompleted", { mode: "number" }).default(0).notNull(),
  recordedAt: timestamp("recordedAt").defaultNow().notNull(),
});

export type PlatformStats = typeof platformStats.$inferSelect;
export type InsertPlatformStats = typeof platformStats.$inferInsert;

/**
 * User notifications
 */
export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  type: varchar("type", { length: 50 }).notNull(), // "deposit_confirmed", "withdrawal_approved", "game_result", etc.
  title: varchar("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  relatedEntityType: varchar("relatedEntityType", { length: 50 }),
  relatedEntityId: int("relatedEntityId"),
  isRead: boolean("isRead").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  readAt: timestamp("readAt"),
});

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;
