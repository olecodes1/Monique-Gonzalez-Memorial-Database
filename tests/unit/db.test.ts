import { describe, expect, it } from 'vitest';
import { translateSql } from '../../api/_lib/db';

describe('translateSql', () => {
  it('maps MySQL-style mg_ table names to the mg schema', () => {
    expect(translateSql('SELECT * FROM mg_members WHERE member_id = ?')).toBe(
      'SELECT * FROM mg.members WHERE member_id = $1',
    );
  });

  it('converts ? placeholders to numbered Postgres parameters', () => {
    expect(translateSql('INSERT INTO mg_users (username, role) VALUES (?, ?)')).toBe(
      'INSERT INTO mg.users (username, role) VALUES ($1, $2)',
    );
  });

  it('does not change question marks inside string literals', () => {
    expect(translateSql("SELECT * FROM mg_members WHERE notes = 'why?' AND name = ?")).toBe(
      "SELECT * FROM mg.members WHERE notes = 'why?' AND name = $1",
    );
  });

  it('converts DATE_ADD and DATE_SUB interval expressions', () => {
    expect(translateSql('SELECT DATE_ADD(NOW(), INTERVAL ? SECOND)')).toBe(
      "SELECT (NOW() + (INTERVAL '1 second' * $1))",
    );
    expect(translateSql('SELECT DATE_SUB(NOW(), INTERVAL ? SECOND)')).toBe(
      "SELECT (NOW() - (INTERVAL '1 second' * $1))",
    );
  });

  it('supports LIMIT and OFFSET parameters', () => {
    expect(translateSql('SELECT * FROM mg_members LIMIT ? OFFSET ?')).toBe(
      'SELECT * FROM mg.members LIMIT $1 OFFSET $2',
    );
  });
});
