require('dotenv').config({
  path: require('node:fs').existsSync('.env') ? '.env' : '.env.example'
});
const mysql = require('mysql2/promise');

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
      `CREATE TABLE IF NOT EXISTS meeting_occurrence_cancellations (
        meeting_date DATE NOT NULL,
        cancelled_by BIGINT UNSIGNED NULL,
        cancelled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (meeting_date),
        CONSTRAINT fk_meeting_occurrence_cancellation_user
          FOREIGN KEY (cancelled_by) REFERENCES users (id) ON DELETE SET NULL
      ) ENGINE=InnoDB`
    );
    console.log('Meeting management migration completed.');
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error('Meeting management migration failed:', error.message);
  process.exitCode = 1;
});
