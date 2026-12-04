require('dotenv').config({ path: require('node:fs').existsSync('.env') ? '.env' : '.env.example' });
const mysql = require('mysql2/promise');

async function columnExists(connection, table, column) {
  const [rows] = await connection.execute(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [table, column]
  );
  return rows.length > 0;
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
    if (!(await columnExists(connection, 'members', 'registration_fee_due'))) {
      await connection.execute(
        'ALTER TABLE members ADD COLUMN registration_fee_due DECIMAL(12,2) NULL DEFAULT NULL AFTER registration_fee_paid'
      );
    }
    await connection.execute(
      'UPDATE members SET registration_fee_due = registration_fee_paid WHERE registration_fee_due IS NULL'
    );
    await connection.execute(
      'ALTER TABLE members MODIFY COLUMN registration_fee_due DECIMAL(12,2) NOT NULL DEFAULT 0.00'
    );
    console.log('Registration fee migration completed.');
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(`Registration fee migration failed: ${error.message}`);
  process.exitCode = 1;
});
