import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { TRPCError } from "@trpc/server";
import {
  getUserById,
  placeBet,
  getUserBets,
  getLatestGameRound,
  getGameRoundById,
  getOrCreateWalletAddress,
  getUserWalletAddresses,
  createDeposit,
  getUserDeposits,
  createWithdrawalRequest,
  getUserWithdrawals,
  getPendingDeposits,
  getPendingWithdrawals,
  approveWithdrawal,
  rejectWithdrawal,
  completeWithdrawal,
  getUserNotifications,
  markNotificationAsRead,
  getAllUsers,
  suspendUser,
  unsuspendUser,
  getOrCreateGameConfig,
  updateGameConfig,
  logTransaction,
  getPlatformStats,
} from "./db";
import {
  generateUSDTAddress,
  generateBTCAddress,
  validateAddress,
  convertToUSD,
  convertFromUSD,
  getCryptoPrice,
} from "./cryptoService";
import { getMultiplier, validateBetAmount } from "./gameEngine";
import {
  getGameStatus,
  getCurrentRoundNumber,
} from "./gameEngine";

// ============ ADMIN PROCEDURE ============
const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Admin access required" });
  }
  return next({ ctx });
});

export const appRouter = router({
  system: systemRouter,

  // ============ AUTH ============
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  // ============ GAME ============
  game: router({
    getStatus: publicProcedure.query(async () => {
      return getGameStatus();
    }),

    getCurrentRound: publicProcedure.query(async () => {
      const round = await getLatestGameRound();
      if (!round) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No active round" });
      }
      return round;
    }),

    getRound: publicProcedure.input(z.object({ roundId: z.number() })).query(async ({ input }) => {
      const round = await getGameRoundById(input.roundId);
      if (!round) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Round not found" });
      }
      return round;
    }),

    placeBet: protectedProcedure
      .input(
        z.object({
          prediction: z.enum(["red", "green", "violet"]),
          amountUsd: z.number().positive(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const user = await getUserById(ctx.user.id);
        if (!user) {
          throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
        }

        // Validate bet amount
        const validation = await validateBetAmount(input.amountUsd);
        if (!validation.valid) {
          throw new TRPCError({ code: "BAD_REQUEST", message: validation.error });
        }

        // Check balance
        if (parseFloat(user.balanceUsd.toString()) < input.amountUsd) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Insufficient balance" });
        }

        // Get current round
        const round = await getLatestGameRound();
        if (!round || round.status !== "active") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "No active round" });
        }

        // Get multiplier
        const multiplier = await getMultiplier(input.prediction);

        // Place bet
        const betResult = await placeBet(
          ctx.user.id,
          round.id,
          input.prediction,
          input.amountUsd,
          multiplier
        );

        return { success: true, betId: 0 };
      }),

    getMyBets: protectedProcedure
      .input(z.object({ limit: z.number().default(50) }).optional())
      .query(async ({ ctx, input }) => {
        return getUserBets(ctx.user.id, input?.limit);
      }),
  }),

  // ============ WALLET ============
  wallet: router({
    getBalance: protectedProcedure.query(async ({ ctx }) => {
      const user = await getUserById(ctx.user.id);
      if (!user) {
        throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
      }
      return {
        balanceUsd: parseFloat(user.balanceUsd.toString()),
        totalDeposited: parseFloat(user.totalDeposited.toString()),
        totalWithdrawn: parseFloat(user.totalWithdrawn.toString()),
        totalWinnings: parseFloat(user.totalWinnings.toString()),
        totalLosses: parseFloat(user.totalLosses.toString()),
      };
    }),

    getAddresses: protectedProcedure.query(async ({ ctx }) => {
      return getUserWalletAddresses(ctx.user.id);
    }),

    getOrCreateDepositAddress: protectedProcedure
      .input(z.object({ cryptoType: z.enum(["USDT", "BTC"]) }))
      .query(async ({ ctx, input }) => {
        let address = "";
        let network = "";

        if (input.cryptoType === "USDT") {
          address = generateUSDTAddress();
          network = "ethereum";
        } else {
          address = generateBTCAddress();
          network = "bitcoin";
        }

        const walletAddr = await getOrCreateWalletAddress(
          ctx.user.id,
          input.cryptoType,
          address,
          network
        );

        return {
          address: walletAddr?.address,
          cryptoType: walletAddr?.cryptoType,
          network: walletAddr?.network,
        };
      }),

    getDeposits: protectedProcedure
      .input(z.object({ limit: z.number().default(50) }).optional())
      .query(async ({ ctx, input }) => {
        return getUserDeposits(ctx.user.id, input?.limit);
      }),

    getWithdrawals: protectedProcedure
      .input(z.object({ limit: z.number().default(50) }).optional())
      .query(async ({ ctx, input }) => {
        return getUserWithdrawals(ctx.user.id, input?.limit);
      }),

    requestWithdrawal: protectedProcedure
      .input(
        z.object({
          cryptoType: z.enum(["USDT", "BTC"]),
          amountUsd: z.number().positive(),
          toAddress: z.string(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        // Validate address
        if (!validateAddress(input.toAddress, input.cryptoType)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid address format" });
        }

        // Convert to crypto amount
        const amountCrypto = convertFromUSD(input.amountUsd, input.cryptoType);
        const exchangeRate = getCryptoPrice(input.cryptoType);

        // Create withdrawal request
        const result = await createWithdrawalRequest(
          ctx.user.id,
          input.cryptoType,
          amountCrypto,
          input.amountUsd,
          exchangeRate,
          input.toAddress
        );

        const withdrawalId = typeof result === 'number' ? result : 0;
        await logTransaction(
          "withdrawal_requested",
          "withdrawal",
          withdrawalId,
          ctx.user.id,
          undefined,
          { amountUsd: input.amountUsd, cryptoType: input.cryptoType }
        );

        return { success: true, withdrawalId: result || 0 };
      }),
  }),

  // ============ NOTIFICATIONS ============
  notifications: router({
    getAll: protectedProcedure
      .input(z.object({ limit: z.number().default(50) }).optional())
      .query(async ({ ctx, input }) => {
        return getUserNotifications(ctx.user.id, input?.limit);
      }),

    markAsRead: protectedProcedure
      .input(z.object({ notificationId: z.number() }))
      .mutation(async ({ input }) => {
        await markNotificationAsRead(input.notificationId);
        return { success: true } as const;
      }),
  }),

  // ============ ADMIN ============
  admin: router({
    // User Management
    getAllUsers: adminProcedure
      .input(z.object({ limit: z.number().default(100), offset: z.number().default(0) }).optional())
      .query(async ({ input }) => {
        return getAllUsers(input?.limit, input?.offset);
      }),

    suspendUser: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await suspendUser(input.userId);
        await logTransaction("user_suspended", "user", input.userId, undefined, ctx.user.id);
        return { success: true } as const;
      }),

    unsuspendUser: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await unsuspendUser(input.userId);
        await logTransaction("user_unsuspended", "user", input.userId, undefined, ctx.user.id);
        return { success: true } as const;
      }),

    // Deposit Management
    getPendingDeposits: adminProcedure
      .input(z.object({ limit: z.number().default(100) }).optional())
      .query(async ({ input }) => {
        return getPendingDeposits(input?.limit);
      }),

    approveDeposit: adminProcedure
      .input(z.object({ depositId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        // In production, this would verify the blockchain transaction
        await logTransaction(
          "deposit_approved",
          "deposit",
          input.depositId,
          undefined,
          ctx.user.id
        );
        return { success: true } as const;
      }),

    // Withdrawal Management
    getPendingWithdrawals: adminProcedure
      .input(z.object({ limit: z.number().default(100) }).optional())
      .query(async ({ input }) => {
        return getPendingWithdrawals(input?.limit);
      }),

    approveWithdrawal: adminProcedure
      .input(z.object({ withdrawalId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await approveWithdrawal(input.withdrawalId, ctx.user.id);
        await logTransaction(
          "withdrawal_approved",
          "withdrawal",
          input.withdrawalId,
          undefined,
          ctx.user.id
        );
        return { success: true };
      }),

    rejectWithdrawal: adminProcedure
      .input(z.object({ withdrawalId: z.number(), reason: z.string() }))
      .mutation(async ({ ctx, input }) => {
        await rejectWithdrawal(input.withdrawalId, ctx.user.id, input.reason);
        await logTransaction(
          "withdrawal_rejected",
          "withdrawal",
          input.withdrawalId,
          undefined,
          ctx.user.id,
          { reason: input.reason }
        );
        return { success: true };
      }),

    completeWithdrawal: adminProcedure
      .input(z.object({ withdrawalId: z.number(), transactionHash: z.string() }))
      .mutation(async ({ ctx, input }) => {
        await completeWithdrawal(input.withdrawalId, input.transactionHash);
        await logTransaction(
          "withdrawal_completed",
          "withdrawal",
          input.withdrawalId,
          undefined,
          ctx.user.id,
          { transactionHash: input.transactionHash }
        );
        return { success: true };
      }),

    // Game Configuration
    getGameConfig: adminProcedure.query(async () => {
      return getOrCreateGameConfig();
    }),

    updateGameConfig: adminProcedure
      .input(
        z.object({
          houseEdgePercent: z.number().optional(),
          minimumBet: z.number().optional(),
          maximumBet: z.number().optional(),
          redMultiplier: z.number().optional(),
          greenMultiplier: z.number().optional(),
          violetMultiplier: z.number().optional(),
          isGameActive: z.boolean().optional(),
          maintenanceMode: z.boolean().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const updates: Record<string, unknown> = {};

        if (input.houseEdgePercent !== undefined) updates.houseEdgePercent = input.houseEdgePercent;
        if (input.minimumBet !== undefined) updates.minimumBet = input.minimumBet;
        if (input.maximumBet !== undefined) updates.maximumBet = input.maximumBet;
        if (input.redMultiplier !== undefined) updates.redMultiplier = input.redMultiplier;
        if (input.greenMultiplier !== undefined) updates.greenMultiplier = input.greenMultiplier;
        if (input.violetMultiplier !== undefined) updates.violetMultiplier = input.violetMultiplier;
        if (input.isGameActive !== undefined) updates.isGameActive = input.isGameActive;
        if (input.maintenanceMode !== undefined) updates.maintenanceMode = input.maintenanceMode;

        await updateGameConfig(updates);
        await logTransaction(
          "game_config_updated",
          "gameConfig",
          1,
          undefined,
          ctx.user.id,
          updates
        );

        return { success: true };
      }),

    // Platform Statistics
    getPlatformStats: adminProcedure.query(async () => {
      return getPlatformStats();
    }),
  }),
});

export type AppRouter = typeof appRouter;
