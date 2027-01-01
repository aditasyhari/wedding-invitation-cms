import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

const timestampDefault = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const invitationSettings = sqliteTable('invitation_settings', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  brideName: text('bride_name').notNull(),
  brideParents: text('bride_parents').notNull(),
  groomName: text('groom_name').notNull(),
  groomParents: text('groom_parents').notNull(),
  akadDate: text('akad_date').notNull(),
  akadTime: text('akad_time').notNull(),
  akadLocation: text('akad_location').notNull(),
  akadMapsUrl: text('akad_maps_url').notNull(),
  resepsiDate: text('resepsi_date').notNull(),
  resepsiTime: text('resepsi_time').notNull(),
  resepsiLocation: text('resepsi_location').notNull(),
  resepsiMapsUrl: text('resepsi_maps_url').notNull(),
  resepsi2Label: text('resepsi2_label'),
  resepsi2Date: text('resepsi2_date'),
  resepsi2Time: text('resepsi2_time'),
  resepsi2Location: text('resepsi2_location'),
  resepsi2MapsUrl: text('resepsi2_maps_url'),
  heroPhotoUrl: text('hero_photo_url').notNull(),
  heroPhotoFileId: text('hero_photo_file_id'),
  bridePhotoUrl: text('bride_photo_url'),
  bridePhotoFileId: text('bride_photo_file_id'),
  groomPhotoUrl: text('groom_photo_url'),
  groomPhotoFileId: text('groom_photo_file_id'),
  ogImageUrl: text('og_image_url').notNull(),
  ogImageFileId: text('og_image_file_id'),
  bankName: text('bank_name').notNull(),
  bankAccount: text('bank_account').notNull(),
  bankHolder: text('bank_holder').notNull(),
  qrisUrl: text('qris_url'),
  qrisFileId: text('qris_file_id'),
  bgmUrl: text('bgm_url').notNull(),
  whatsappTemplate: text('whatsapp_template').notNull(),
  updatedAt: text('updated_at').notNull().default(timestampDefault),
});

export const loveStory = sqliteTable('love_story', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sortOrder: integer('sort_order').notNull().default(0),
  title: text('title').notNull(),
  dateLabel: text('date_label').notNull(),
  description: text('description').notNull(),
  photoUrl: text('photo_url'),
  imagekitFileId: text('imagekit_file_id'),
  createdAt: text('created_at').notNull().default(timestampDefault),
});

export const galleries = sqliteTable('galleries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sortOrder: integer('sort_order').notNull().default(0),
  caption: text('caption').notNull().default(''),
  category: text('category', { enum: ['cover', 'portrait', 'landscape'] })
    .notNull()
    .default('portrait'),
  photoUrl: text('photo_url').notNull(),
  imagekitFileId: text('imagekit_file_id'),
  createdAt: text('created_at').notNull().default(timestampDefault),
});

export const invitedGuests = sqliteTable('invited_guests', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  category: text('category', { enum: ['Keluarga', 'Teman', 'VIP'] })
    .notNull()
    .default('Teman'),
  phone: text('phone'),
  isSent: integer('is_sent', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull().default(timestampDefault),
});

export const rsvpMessages = sqliteTable('rsvp_messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  guestName: text('guest_name').notNull(),
  attendance: text('attendance', { enum: ['hadir', 'tidak_hadir', 'ragu'] })
    .notNull()
    .default('ragu'),
  guestCount: integer('guest_count').notNull().default(1),
  message: text('message').notNull().default(''),
  createdAt: text('created_at').notNull().default(timestampDefault),
});

export type InvitationSettings = typeof invitationSettings.$inferSelect;
export type NewInvitationSettings = typeof invitationSettings.$inferInsert;
export type LoveStoryChapter = typeof loveStory.$inferSelect;
export type NewLoveStoryChapter = typeof loveStory.$inferInsert;
export type GalleryPhoto = typeof galleries.$inferSelect;
export type NewGalleryPhoto = typeof galleries.$inferInsert;
export type InvitedGuest = typeof invitedGuests.$inferSelect;
export type NewInvitedGuest = typeof invitedGuests.$inferInsert;
export type RsvpMessage = typeof rsvpMessages.$inferSelect;
export type NewRsvpMessage = typeof rsvpMessages.$inferInsert;
