import { execute, queryOne } from './db.js';
import { HttpError } from './http.js';

const PK_MAP: Record<string, string> = {
  mg_members: 'member_id',
  mg_deceased_details: 'detail_id',
  mg_tributes: 'tribute_id',
  mg_media: 'media_id',
  mg_documents: 'document_id',
};

/** Soft-delete a row and write a snapshot to mg_deleted_items. */
export async function softDelete(
  table: string,
  id: number,
  filePath: string | null,
  userId: number | null,
): Promise<boolean> {
  const pk = PK_MAP[table];
  if (!pk) throw new HttpError(400, 'Unsupported table.');
  const row = await queryOne<Record<string, unknown>>(
    `SELECT * FROM \`${table}\` WHERE \`${pk}\` = ? AND deleted_at IS NULL`,
    [id],
  );
  if (!row) return false;

  await execute(`UPDATE \`${table}\` SET deleted_at = NOW() WHERE \`${pk}\` = ?`, [id]);
  await execute(
    `INSERT INTO mg_deleted_items (entity_table, entity_id, source_path, data_json, deleted_by)
     VALUES (?, ?, ?, ?, ?)`,
    [table, id, filePath || null, JSON.stringify(row), userId],
  );
  return true;
}

/** Restore a soft-deleted row from the recycle bin. */
export async function restoreDeleted(deletedId: number): Promise<boolean> {
  const item = await queryOne<{
    deleted_id: number;
    entity_table: string;
    entity_id: number;
  }>(
    'SELECT deleted_id, entity_table, entity_id FROM mg_deleted_items WHERE deleted_id = ? AND restored_at IS NULL',
    [deletedId],
  );
  if (!item) return false;

  const pk = PK_MAP[item.entity_table];
  if (!pk) return false;

  await execute(
    `UPDATE \`${item.entity_table}\` SET deleted_at = NULL WHERE \`${pk}\` = ? AND deleted_at IS NOT NULL`,
    [item.entity_id],
  );
  await execute('UPDATE mg_deleted_items SET restored_at = NOW() WHERE deleted_id = ?', [deletedId]);
  return true;
}
