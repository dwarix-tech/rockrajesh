export function nextAdmissionRef(db) {
  const year = new Date().getFullYear();
  const prefix = `RRA-${year}-`;
  const row = db
    .prepare('SELECT ref_no FROM admissions WHERE ref_no LIKE ? ORDER BY id DESC LIMIT 1')
    .get(`${prefix}%`);

  let seq = 1;
  if (row && row.ref_no) {
    const tail = Number(row.ref_no.slice(prefix.length));
    if (Number.isFinite(tail) && tail >= 1) {
      seq = tail + 1;
    }
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
}
