CREATE TABLE `galleries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`caption` text DEFAULT '' NOT NULL,
	`category` text DEFAULT 'portrait' NOT NULL,
	`photo_url` text NOT NULL,
	`imagekit_file_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `invitation_settings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bride_name` text NOT NULL,
	`bride_parents` text NOT NULL,
	`groom_name` text NOT NULL,
	`groom_parents` text NOT NULL,
	`akad_date` text NOT NULL,
	`akad_time` text NOT NULL,
	`akad_location` text NOT NULL,
	`akad_maps_url` text NOT NULL,
	`resepsi_date` text NOT NULL,
	`resepsi_time` text NOT NULL,
	`resepsi_location` text NOT NULL,
	`resepsi_maps_url` text NOT NULL,
	`hero_photo_url` text NOT NULL,
	`hero_photo_file_id` text,
	`og_image_url` text NOT NULL,
	`bank_name` text NOT NULL,
	`bank_account` text NOT NULL,
	`bank_holder` text NOT NULL,
	`qris_url` text,
	`bgm_url` text NOT NULL,
	`whatsapp_template` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `invited_guests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`category` text DEFAULT 'Teman' NOT NULL,
	`phone` text,
	`is_sent` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invited_guests_slug_unique` ON `invited_guests` (`slug`);--> statement-breakpoint
CREATE TABLE `love_story` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`title` text NOT NULL,
	`date_label` text NOT NULL,
	`description` text NOT NULL,
	`photo_url` text,
	`imagekit_file_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rsvp_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`guest_name` text NOT NULL,
	`attendance` text DEFAULT 'ragu' NOT NULL,
	`guest_count` integer DEFAULT 1 NOT NULL,
	`message` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
