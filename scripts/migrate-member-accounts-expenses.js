require('dotenv').config({ path: require('node:fs').existsSync('.env') ? '.env' : '.env.example' });
const mysql = require('mysql2/promise');

async function exists(connection, table, column) {
  const [rows] = await connection.execute(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function indexExists(connection, table, index) {
  const [rows] = await connection.execute(
    `SELECT 1 FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?`,
    [table, index]
  );
  return rows.length > 0;
}

async function constraintExists(connection, table, constraint) {
  const [rows] = await connection.execute(
    `SELECT 1 FROM information_schema.table_constraints
     WHERE table_schema = DATABASE() AND table_name = ? AND constraint_name = ?`,
    [table, constraint]
  );
  return rows.length > 0;
}

async function ensureColumn(connection, table, column, definition) {
  if (!(await exists(connection, table, column))) {
    await connection.execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

async function ensureIndex(connection, table, index, definition) {
  if (!(await indexExists(connection, table, index))) {
    await connection.execute(`ALTER TABLE \`${table}\` ADD ${definition}`);
  }
}

async function dropIndex(connection, table, index) {
  if (await indexExists(connection, table, index)) {
    await connection.execute(`ALTER TABLE \`${table}\` DROP INDEX \`${index}\``);
  }
}

async function ensureForeignKey(connection, table, name, definition) {
  if (!(await constraintExists(connection, table, name))) {
    await connection.execute(`ALTER TABLE \`${table}\` ADD CONSTRAINT \`${name}\` ${definition}`);
  }
}

async function main() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
  });

  try {
    await connection.execute(
      `CREATE TABLE IF NOT EXISTS member_accounts (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        member_id BIGINT UNSIGNED NOT NULL,
        subgroup_code CHAR(1) NOT NULL,
        account_number SMALLINT UNSIGNED NOT NULL,
        account_label VARCHAR(24) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_member_account_number (member_id, subgroup_code, account_number),
        UNIQUE KEY uq_member_account_label (member_id, subgroup_code, account_label),
        KEY idx_member_accounts_subgroup (subgroup_code, member_id),
        CONSTRAINT fk_member_account_member FOREIGN KEY (member_id)
          REFERENCES members (id) ON DELETE RESTRICT,
        CONSTRAINT fk_member_account_subgroup FOREIGN KEY (subgroup_code)
          REFERENCES subgroups (code) ON DELETE RESTRICT
      ) ENGINE=InnoDB`
    );

    await connection.execute(
      `INSERT INTO member_accounts (member_id, subgroup_code, account_number, account_label)
       SELECT id, subgroup_code, 1, '1' FROM members WHERE subgroup_code IN ('A', 'B', 'C', 'D')
       ON DUPLICATE KEY UPDATE account_label = VALUES(account_label)`
    );
    for (const [table, definition] of [
      ['transactions', 'BIGINT UNSIGNED NULL'],
      ['contributions', 'BIGINT UNSIGNED NULL'],
      ['loans', 'BIGINT UNSIGNED NULL'],
      ['subgroup_member_meeting_records', 'BIGINT UNSIGNED NULL'],
      ['subgroup_member_meeting_revisions', 'BIGINT UNSIGNED NULL'],
      ['attendance', 'BIGINT UNSIGNED NULL'],
      ['attendance_fines', 'BIGINT UNSIGNED NULL']
    ]) {
      await ensureColumn(connection, table, 'account_id', definition);
    }

    await connection.execute(
      `UPDATE transactions t JOIN member_accounts a ON a.member_id = t.related_id
       JOIN members m ON m.id = a.member_id AND m.subgroup_code = a.subgroup_code
       SET t.account_id = a.id
       WHERE t.account_id IS NULL AND t.transaction_type IN ('fine', 'social', 'savings')`
    );
    await connection.execute(
      `UPDATE contributions c JOIN member_accounts a ON a.member_id = c.member_id
       JOIN members m ON m.id = a.member_id AND m.subgroup_code = a.subgroup_code
       SET c.account_id = a.id WHERE c.account_id IS NULL AND c.category <> 'registration_fee'`
    );
    await connection.execute(
      `UPDATE loans l JOIN member_accounts a
       ON a.member_id = l.member_id
       JOIN members m ON m.id = l.member_id AND m.subgroup_code = a.subgroup_code
       SET l.account_id = a.id WHERE l.account_id IS NULL`
    );
    await connection.execute(
      `UPDATE transactions t JOIN loans l ON l.id = t.related_id
       SET t.account_id = l.account_id
       WHERE t.account_id IS NULL
         AND t.transaction_type IN ('loan_disbursement', 'loan_repayment', 'loan_return')`
    );
    await connection.execute(
      `UPDATE subgroup_member_meeting_records r JOIN member_accounts a
       ON a.member_id = r.member_id AND a.subgroup_code = r.subgroup_code
       SET r.account_id = a.id WHERE r.account_id IS NULL`
    );
    await connection.execute(
      `UPDATE subgroup_member_meeting_revisions r JOIN member_accounts a
       ON a.member_id = r.member_id AND a.subgroup_code = r.subgroup_code
       SET r.account_id = a.id WHERE r.account_id IS NULL`
    );
    await connection.execute(
      `UPDATE attendance a JOIN member_accounts ma ON ma.member_id = a.member_id
       JOIN members m ON m.id = a.member_id AND m.subgroup_code = ma.subgroup_code
       SET a.account_id = ma.id WHERE a.account_id IS NULL`
    );
    await connection.execute(
      `UPDATE attendance_fines f JOIN member_accounts ma
       ON ma.member_id = f.member_id AND ma.subgroup_code = f.subgroup_code
       SET f.account_id = ma.id WHERE f.account_id IS NULL`
    );

    await ensureIndex(
      connection, 'subgroup_member_meeting_records', 'idx_subgroup_records_meeting',
      'KEY idx_subgroup_records_meeting (meeting_id)'
    );
    await dropIndex(connection, 'subgroup_member_meeting_records', 'uq_subgroup_member_meeting');
    await ensureIndex(
      connection, 'subgroup_member_meeting_records', 'uq_subgroup_account_meeting',
      'UNIQUE KEY uq_subgroup_account_meeting (meeting_id, account_id)'
    );
    if (await constraintExists(connection, 'attendance_fines', 'fk_attendance_fine_attendance')) {
      await connection.execute('ALTER TABLE attendance_fines DROP FOREIGN KEY fk_attendance_fine_attendance');
    }
    await ensureIndex(
      connection, 'attendance', 'idx_attendance_meeting',
      'KEY idx_attendance_meeting (meeting_id)'
    );
    await dropIndex(connection, 'attendance', 'uq_attendance_meeting_member');
    await ensureIndex(
      connection, 'attendance', 'uq_attendance_meeting_account',
      'UNIQUE KEY uq_attendance_meeting_account (meeting_id, account_id)'
    );
    await dropIndex(connection, 'attendance_fines', 'uq_attendance_fine_assessment');
    await ensureIndex(
      connection, 'attendance_fines', 'uq_attendance_fine_assessment',
      'UNIQUE KEY uq_attendance_fine_assessment (absence_meeting_id, account_id)'
    );
    await ensureForeignKey(
      connection, 'attendance_fines', 'fk_attendance_fine_attendance',
      'FOREIGN KEY (absence_meeting_id, account_id) REFERENCES attendance (meeting_id, account_id) ON DELETE CASCADE'
    );
    for (const [table, key, definition] of [
      ['loans', 'fk_loans_account', 'FOREIGN KEY (account_id) REFERENCES member_accounts (id) ON DELETE RESTRICT'],
      ['transactions', 'fk_transactions_account', 'FOREIGN KEY (account_id) REFERENCES member_accounts (id) ON DELETE RESTRICT'],
      ['contributions', 'fk_contributions_account', 'FOREIGN KEY (account_id) REFERENCES member_accounts (id) ON DELETE RESTRICT'],
      ['subgroup_member_meeting_records', 'fk_subgroup_member_record_account', 'FOREIGN KEY (account_id) REFERENCES member_accounts (id) ON DELETE RESTRICT'],
      ['subgroup_member_meeting_revisions', 'fk_subgroup_member_revision_account', 'FOREIGN KEY (account_id) REFERENCES member_accounts (id) ON DELETE RESTRICT'],
      ['attendance', 'fk_attendance_account', 'FOREIGN KEY (account_id) REFERENCES member_accounts (id) ON DELETE RESTRICT'],
      ['attendance_fines', 'fk_attendance_fine_account', 'FOREIGN KEY (account_id) REFERENCES member_accounts (id) ON DELETE RESTRICT']
    ]) {
      await ensureForeignKey(connection, table, key, definition);
    }

    await ensureColumn(connection, 'subgroup_cashbook_submissions', 'expenses', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00');
    await ensureColumn(connection, 'subgroup_cashbook_revisions', 'expenses', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00');
    await connection.execute(
      `CREATE TABLE IF NOT EXISTS subgroup_expenses (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        meeting_id BIGINT UNSIGNED NOT NULL,
        subgroup_code CHAR(1) NOT NULL,
        amount DECIMAL(12,2) NOT NULL,
        description VARCHAR(500) NOT NULL,
        extracted_text MEDIUMTEXT NOT NULL,
        original_name VARCHAR(255) NOT NULL,
        stored_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(120) NOT NULL,
        file_size BIGINT UNSIGNED NOT NULL,
        submitted_by BIGINT UNSIGNED NULL,
        chairperson_approved_by BIGINT UNSIGNED NULL,
        chairperson_approved_at DATETIME NULL,
        financial_secretary_approved_by BIGINT UNSIGNED NULL,
        financial_secretary_approved_at DATETIME NULL,
        status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
        sms_status ENUM('not_sent', 'sent', 'failed') NOT NULL DEFAULT 'not_sent',
        sms_error VARCHAR(500) NULL,
        transaction_id BIGINT UNSIGNED NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_subgroup_expenses_meeting (meeting_id, subgroup_code, status),
        CONSTRAINT fk_subgroup_expense_meeting FOREIGN KEY (meeting_id)
          REFERENCES meetings (id) ON DELETE RESTRICT,
        CONSTRAINT fk_subgroup_expense_subgroup FOREIGN KEY (subgroup_code)
          REFERENCES subgroups (code) ON DELETE RESTRICT,
        CONSTRAINT fk_subgroup_expense_submitter FOREIGN KEY (submitted_by)
          REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT fk_subgroup_expense_chair FOREIGN KEY (chairperson_approved_by)
          REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT fk_subgroup_expense_finsec FOREIGN KEY (financial_secretary_approved_by)
          REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT fk_subgroup_expense_transaction FOREIGN KEY (transaction_id)
          REFERENCES transactions (id) ON DELETE RESTRICT,
        CONSTRAINT chk_subgroup_expense_amount CHECK (amount > 0)
      ) ENGINE=InnoDB`
    );
    await ensureColumn(connection, 'subgroup_expenses', 'transaction_id', 'BIGINT UNSIGNED NULL');
    await ensureForeignKey(
      connection, 'subgroup_expenses', 'fk_subgroup_expense_transaction',
      'FOREIGN KEY (transaction_id) REFERENCES transactions (id) ON DELETE RESTRICT'
    );
    console.log('Member account and subgroup expense migration completed.');
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(`Member account and subgroup expense migration failed: ${error.message}`);
  process.exitCode = 1;
});
