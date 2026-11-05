CREATE TABLE `fitness_records` (
	`owner` text NOT NULL,
	`kind` text NOT NULL,
	`key` text NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`owner`, `kind`, `key`)
);
