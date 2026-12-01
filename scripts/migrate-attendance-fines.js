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
    const [indexes] = await connection.execute(
      `SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns_in_index,
         MIN(non_unique) AS non_unique
       FROM information_schema.statistics
       WHERE table_schema = DATABASE() AND table_name = 'attendance'
       GROUP BY index_name`
    );
    const hasUniqueAttendancePair = indexes.some((index) =>
      Number(index.non_unique) === 0 &&
      index.columns_in_index === 'meeting_id,member_id'
    );
    if (!hasUniqueAttendancePair) {
      const [[duplicates]] = await connection.execute(
        `SELECT COUNT(*) AS duplicate_groups
         FROM (
           SELECT meeting_id, member_id FROM attendance
           GROUP BY meeting_id, member_id HAVING COUNT(*) > 1
         ) AS duplicate_attendance`
      );
      if (Number(duplicates.duplicate_groups) > 0) {
        throw new Error(
          'Attendance contains duplicate meeting/member rows. Resolve those duplicates before adding the attendance-fine migration.'
        );
      }
      await connection.execute(
        'ALTER TABLE attendance ADD UNIQUE KEY uq_attendance_meeting_member (meeting_id, member_id)'
      );
    }

    await connection.execute(
      `CREATE TABLE IF NOT EXISTS attendance_fines (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        absence_meeting_id BIGINT UNSIGNED NOT NULL,
        member_id BIGINT UNSIGNED NOT NULL,
        subgroup_code CHAR(1) NOT NULL,
        amount DECIMAL(12,2) NOT NULL DEFAULT 200.00,
        status ENUM('unpaid', 'paid', 'voided') NOT NULL DEFAULT 'unpaid',
        paid_meeting_id BIGINT UNSIGNED NULL,
        assessed_by BIGINT UNSIGNED NULL,
        paid_by BIGINT UNSIGNED NULL,
        paid_at DATETIME NULL,
        voided_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_attendance_fine_assessment (absence_meeting_id, member_id),
        KEY idx_attendance_fines_due (subgroup_code, status, absence_meeting_id),
        CONSTRAINT fk_attendance_fine_attendance
          FOREIGN KEY (absence_meeting_id, member_id)
          REFERENCES attendance (meeting_id, member_id) ON DELETE CASCADE,
        CONSTRAINT fk_attendance_fine_subgroup
          FOREIGN KEY (subgroup_code) REFERENCES subgroups (code) ON DELETE RESTRICT,
        CONSTRAINT fk_attendance_fine_paid_meeting
          FOREIGN KEY (paid_meeting_id) REFERENCES meetings (id) ON DELETE SET NULL,
        CONSTRAINT fk_attendance_fine_assessed_user
          FOREIGN KEY (assessed_by) REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT fk_attendance_fine_paid_user
          FOREIGN KEY (paid_by) REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT chk_attendance_fine_amount CHECK (amount > 0)
      ) ENGINE=InnoDB`
    );

    console.log('Attendance-fine schema migration completed.');
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error('Attendance-fine schema migration failed:', error.message);
  process.exitCode = 1;
});
