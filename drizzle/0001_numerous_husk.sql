CREATE TABLE `bets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`roundId` int NOT NULL,
	`prediction` enum('red','green','violet') NOT NULL,
	`amountUsd` decimal(18,8) NOT NULL,
	`multiplier` decimal(8,2) NOT NULL,
	`potentialWinnings` decimal(18,8) NOT NULL,
	`isWinner` boolean NOT NULL DEFAULT false,
	`actualWinnings` decimal(18,8) DEFAULT '0',
	`status` enum('pending','won','lost') NOT NULL DEFAULT 'pending',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`settledAt` timestamp,
	CONSTRAINT `bets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `depositAddresses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`cryptoType` enum('USDT','BTC') NOT NULL,
	`network` varchar(50) NOT NULL,
	`address` varchar(255) NOT NULL,
	`privateKeyEncrypted` text,
	`publicKey` text,
	`isActive` boolean NOT NULL DEFAULT true,
	`label` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `depositAddresses_id` PRIMARY KEY(`id`),
	CONSTRAINT `depositAddresses_address_unique` UNIQUE(`address`)
);
--> statement-breakpoint
CREATE TABLE `deposits` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`cryptoType` enum('USDT','BTC') NOT NULL,
	`amountCrypto` decimal(18,8) NOT NULL,
	`amountUsd` decimal(18,8) NOT NULL,
	`exchangeRate` decimal(18,8) NOT NULL,
	`transactionHash` varchar(255),
	`fromAddress` varchar(255),
	`toAddress` varchar(255) NOT NULL,
	`status` enum('pending','confirmed','failed') NOT NULL DEFAULT 'pending',
	`confirmations` int NOT NULL DEFAULT 0,
	`requiredConfirmations` int NOT NULL DEFAULT 6,
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`confirmedAt` timestamp,
	CONSTRAINT `deposits_id` PRIMARY KEY(`id`),
	CONSTRAINT `deposits_transactionHash_unique` UNIQUE(`transactionHash`)
);
--> statement-breakpoint
CREATE TABLE `gameConfig` (
	`id` int AUTO_INCREMENT NOT NULL,
	`houseEdgePercent` decimal(5,2) NOT NULL DEFAULT '10',
	`minimumBet` decimal(18,8) NOT NULL DEFAULT '1',
	`maximumBet` decimal(18,8) NOT NULL DEFAULT '10000',
	`redMultiplier` decimal(8,2) NOT NULL DEFAULT '1.9',
	`greenMultiplier` decimal(8,2) NOT NULL DEFAULT '1.9',
	`violetMultiplier` decimal(8,2) NOT NULL DEFAULT '8.0',
	`roundDurationSeconds` int NOT NULL DEFAULT 60,
	`isGameActive` boolean NOT NULL DEFAULT true,
	`maintenanceMode` boolean NOT NULL DEFAULT false,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `gameConfig_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `gameRounds` (
	`id` int AUTO_INCREMENT NOT NULL,
	`roundNumber` bigint NOT NULL,
	`result` enum('red','green','violet') NOT NULL,
	`resultNumber` int,
	`totalPool` decimal(18,8) NOT NULL DEFAULT '0',
	`houseEarnings` decimal(18,8) NOT NULL DEFAULT '0',
	`winnerCount` int NOT NULL DEFAULT 0,
	`winnerPayout` decimal(18,8) NOT NULL DEFAULT '0',
	`status` enum('active','closed','settled') NOT NULL DEFAULT 'active',
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`endedAt` timestamp,
	`settledAt` timestamp,
	CONSTRAINT `gameRounds_id` PRIMARY KEY(`id`),
	CONSTRAINT `gameRounds_roundNumber_unique` UNIQUE(`roundNumber`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`type` varchar(50) NOT NULL,
	`title` varchar(255) NOT NULL,
	`message` text NOT NULL,
	`relatedEntityType` varchar(50),
	`relatedEntityId` int,
	`isRead` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`readAt` timestamp,
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `platformStats` (
	`id` int AUTO_INCREMENT NOT NULL,
	`totalUsersCount` int NOT NULL DEFAULT 0,
	`activeUsersCount` int NOT NULL DEFAULT 0,
	`totalDepositsUsd` decimal(18,8) NOT NULL DEFAULT '0',
	`totalWithdrawalsUsd` decimal(18,8) NOT NULL DEFAULT '0',
	`totalBetsUsd` decimal(18,8) NOT NULL DEFAULT '0',
	`totalPayoutsUsd` decimal(18,8) NOT NULL DEFAULT '0',
	`platformBalanceUsd` decimal(18,8) NOT NULL DEFAULT '0',
	`totalRoundsCompleted` bigint NOT NULL DEFAULT 0,
	`recordedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `platformStats_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `transactionLogs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int,
	`adminId` int,
	`action` varchar(100) NOT NULL,
	`entityType` varchar(50) NOT NULL,
	`entityId` int NOT NULL,
	`details` json,
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `transactionLogs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `walletAddresses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`cryptoType` enum('USDT','BTC') NOT NULL,
	`address` varchar(255) NOT NULL,
	`network` varchar(50) NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `walletAddresses_id` PRIMARY KEY(`id`),
	CONSTRAINT `walletAddresses_address_unique` UNIQUE(`address`)
);
--> statement-breakpoint
CREATE TABLE `withdrawals` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`cryptoType` enum('USDT','BTC') NOT NULL,
	`amountCrypto` decimal(18,8) NOT NULL,
	`amountUsd` decimal(18,8) NOT NULL,
	`exchangeRate` decimal(18,8) NOT NULL,
	`toAddress` varchar(255) NOT NULL,
	`status` enum('pending','approved','rejected','processing','completed','failed') NOT NULL DEFAULT 'pending',
	`transactionHash` varchar(255),
	`approvedBy` int,
	`rejectionReason` text,
	`networkFee` decimal(18,8) DEFAULT '0',
	`platformFee` decimal(18,8) DEFAULT '0',
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`approvedAt` timestamp,
	`processedAt` timestamp,
	`completedAt` timestamp,
	CONSTRAINT `withdrawals_id` PRIMARY KEY(`id`),
	CONSTRAINT `withdrawals_transactionHash_unique` UNIQUE(`transactionHash`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `balanceUsd` decimal(18,8) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `totalDeposited` decimal(18,8) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `totalWithdrawn` decimal(18,8) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `totalWinnings` decimal(18,8) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `totalLosses` decimal(18,8) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `isActive` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `isSuspended` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_email_unique` UNIQUE(`email`);