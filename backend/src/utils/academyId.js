/**
 * Concurrency-safe unique Academy ID generator backed by id_sequences.
 * Must be invoked inside an active PostgreSQL transaction.
 */
export async function generateAcademyId(client, { branchId, baseCode, role, year = new Date().getFullYear() }) {
  if (!branchId || !Number.isFinite(Number(baseCode))) {
    throw new Error('Valid branchId and baseCode are required to generate academy_id');
  }

  const seqRes = await client.query(
    `INSERT INTO id_sequences (branch_id, year, role, last_seq)
     VALUES ($1, $2, $3, 1)
     ON CONFLICT (branch_id, year, role)
     DO UPDATE SET last_seq = id_sequences.last_seq + 1
     RETURNING last_seq`,
    [branchId, year, role]
  );

  const lastSeq = Number(seqRes.rows[0].last_seq);
  const code = Number(baseCode) + lastSeq;

  if (role === 'student_parent') {
    return `RRA${year}${code}`;
  }
  if (role === 'master') {
    return `RRA${year}M${code}`;
  }
  if (role === 'branch_admin') {
    return `RRA${year}BA${code}`;
  }

  throw new Error(`Unsupported branch sequence role: ${role}`);
}
