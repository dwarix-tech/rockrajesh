import crypto from 'node:crypto';
import { withTransaction } from '../db/pool.js';

export const BRANCH_DEFAULT_FEES = {
  1000: 1500, // Bhimadolu
  2000: 1500, // Dwaraka Tirumala
  3000: 1200, // Pulla
  4000: 1200, // Narayanapuram
  5000: 1200, // Gundugolanu
};

export function defaultFeeForBranch(baseCode) {
  return BRANCH_DEFAULT_FEES[Number(baseCode)] ?? 1200;
}

export function toIsoDate(val) {
  if (!val) return new Date().toISOString().slice(0, 10);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const s = String(val).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : new Date().toISOString().slice(0, 10);
}

export function computeCycleDate(year, monthIndex0, cycleDay) {
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const clampedDay = Math.min(Math.max(1, Number(cycleDay) || 1), daysInMonth);
  const d = new Date(Date.UTC(year, monthIndex0, clampedDay));
  return d.toISOString().slice(0, 10);
}

export function formatPeriodLabel(isoDate) {
  const d = new Date(`${toIsoDate(isoDate)}T00:00:00Z`);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function makeReceiptNumber(paidAt = new Date()) {
  const yr = paidAt.getUTCFullYear();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RRA-RCP-${yr}-${rand}`;
}

export async function createOrUpdateFeePlanAndAdvance(
  client,
  {
    studentUserId,
    branchId,
    branchCode,
    joiningDate,
    customMonthlyFee,
    siblingConcession = 0,
    concessionNotes = null,
    initialAdvancePaid = false,
    paymentMethod = 'Cash',
    advancePaidAt = null,
    recordedBy = null,
  }
) {
  const joinIso = toIsoDate(joiningDate);
  const joinParts = joinIso.split('-').map(Number);
  const cycleDay = joinParts[2] || 1;
  const baseMonthly =
    customMonthlyFee != null && customMonthlyFee !== '' && Number.isFinite(Number(customMonthlyFee))
      ? Math.max(0, Number(customMonthlyFee))
      : defaultFeeForBranch(branchCode);
  const concession =
    siblingConcession != null && siblingConcession !== '' && Number.isFinite(Number(siblingConcession))
      ? Math.max(0, Number(siblingConcession))
      : 0;
  const payableAmount = Math.max(0, baseMonthly - concession);

  const existingPlan = await client.query(
    `SELECT id FROM fee_plans WHERE student_user_id = $1 LIMIT 1`,
    [studentUserId]
  );

  let planRow;
  if (existingPlan.rowCount > 0) {
    const upd = await client.query(
      `UPDATE fee_plans
       SET branch_id = $1, cycle_day = $2, monthly_amount = $3, sibling_concession = $4,
           concession_notes = $5, is_active = TRUE, updated_at = NOW()
       WHERE student_user_id = $6
       RETURNING *`,
      [branchId, cycleDay, baseMonthly, concession, concessionNotes, studentUserId]
    );
    planRow = upd.rows[0];
  } else {
    const ins = await client.query(
      `INSERT INTO fee_plans (student_user_id, branch_id, cycle_day, monthly_amount, sibling_concession, concession_notes, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE)
       RETURNING *`,
      [studentUserId, branchId, cycleDay, baseMonthly, concession, concessionNotes]
    );
    planRow = ins.rows[0];
  }

  let advanceInvoice = null;
  let advancePayment = null;

  const advanceFlag = initialAdvancePaid === true || initialAdvancePaid === 'true' || Number(initialAdvancePaid) > 0;
  if (advanceFlag && payableAmount > 0) {
    const existingAdv = await client.query(
      `SELECT id FROM fee_invoices
       WHERE student_user_id = $1 AND billing_cycle_date = $2 AND bucket = 'advance'
       LIMIT 1`,
      [studentUserId, joinIso]
    );

    if (existingAdv.rowCount === 0) {
      const periodLabel = `${formatPeriodLabel(joinIso)} (Advance)`;
      const advAmount =
        typeof initialAdvancePaid === 'number' || (typeof initialAdvancePaid === 'string' && /^\d+(\.\d+)?$/.test(initialAdvancePaid.trim()))
          ? Math.max(0, Number(initialAdvancePaid))
          : payableAmount;

      const invRes = await client.query(
        `INSERT INTO fee_invoices (
           student_user_id, branch_id, billing_cycle_date, period_label,
           amount_due, amount_paid, bucket, status, due_date, notes
         ) VALUES ($1, $2, $3, $4, $5, $5, 'advance', 'advance', $3, 'Initial admission advance received')
         RETURNING *`,
        [studentUserId, branchId, joinIso, periodLabel, advAmount]
      );
      advanceInvoice = invRes.rows[0];

      const receiptNumber = makeReceiptNumber();
      const cleanPaidAt = advancePaidAt && /^\d{4}-\d{2}-\d{2}$/.test(String(advancePaidAt).trim())
        ? String(advancePaidAt).trim()
        : null;
      const payRes = cleanPaidAt
        ? await client.query(
            `INSERT INTO fee_payments (
               invoice_id, student_user_id, amount_paid, payment_method, receipt_number, paid_at, recorded_by, notes
             ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7, 'Initial admission advance')
             RETURNING *`,
            [advanceInvoice.id, studentUserId, advAmount, paymentMethod || 'Cash', receiptNumber, `${cleanPaidAt}T12:00:00Z`, recordedBy]
          )
        : await client.query(
            `INSERT INTO fee_payments (
               invoice_id, student_user_id, amount_paid, payment_method, receipt_number, recorded_by, notes
             ) VALUES ($1, $2, $3, $4, $5, $6, 'Initial admission advance')
             RETURNING *`,
            [advanceInvoice.id, studentUserId, advAmount, paymentMethod || 'Cash', receiptNumber, recordedBy]
          );
      advancePayment = payRes.rows[0];
    }
  }

  return { plan: planRow, payableAmount, advanceInvoice, advancePayment };
}

/**
 * Strictly cycle-based monthly invoice generation:
 * - Never prorates daily rupees.
 * - Starts checking cycles from the joining month (or next month if an advance covers joining cycle).
 * - Only generates a pending invoice for a month once referenceDate >= cycle_date for that month.
 */
export async function syncCycleInvoicesForStudent(client, plan, joiningDate, referenceDate = new Date()) {
  const refIso = toIsoDate(referenceDate);
  const refDate = new Date(`${refIso}T00:00:00Z`);
  const joinIso = toIsoDate(joiningDate);
  const joinDate = new Date(`${joinIso}T00:00:00Z`);
  const netMonthly = Math.max(0, Number(plan.monthly_amount) - Number(plan.sibling_concession || 0));
  if (netMonthly <= 0) return [];

  const created = [];
  let y = joinDate.getUTCFullYear();
  let m = joinDate.getUTCMonth();

  // Safety cap of 36 months per sync run
  for (let i = 0; i < 36; i += 1) {
    const cycleIso = computeCycleDate(y, m, plan.cycle_day);
    if (cycleIso > refIso) break;

    const existing = await client.query(
      `SELECT id FROM fee_invoices
       WHERE student_user_id = $1
         AND billing_cycle_date = $2
         AND bucket IN ('monthly', 'advance')
       LIMIT 1`,
      [plan.student_user_id, cycleIso]
    );

    if (existing.rowCount === 0) {
      // Check if this is the exact joining cycle and an advance already exists on joinIso
      const advSameMonth =
        i === 0
          ? await client.query(
              `SELECT id FROM fee_invoices
               WHERE student_user_id = $1 AND bucket = 'advance'
                 AND period_label LIKE $2
               LIMIT 1`,
              [plan.student_user_id, `${formatPeriodLabel(cycleIso)}%`]
            )
          : { rowCount: 0 };

      if (advSameMonth.rowCount === 0) {
        const periodLabel = formatPeriodLabel(cycleIso);
        const ins = await client.query(
          `INSERT INTO fee_invoices (
             student_user_id, branch_id, billing_cycle_date, period_label,
             amount_due, amount_paid, bucket, status, due_date, notes
           ) VALUES ($1, $2, $3, $4, $5, 0, 'monthly', 'pending', $3, 'Monthly cycle fee')
           RETURNING *`,
          [plan.student_user_id, plan.branch_id, cycleIso, periodLabel, netMonthly]
        );
        created.push(ins.rows[0]);
      }
    }

    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
    if (new Date(Date.UTC(y, m, 1)) > refDate) break;
  }

  return created;
}

export async function syncAllCycleInvoices(pool, { branchId = null, referenceDate = new Date() } = {}) {
  return withTransaction(pool, async (client) => {
    // Serialize concurrent sync calls in PostgreSQL so rapid clicks cannot create duplicate cycle invoices
    await client.query(`SELECT pg_advisory_xact_lock(987654321)`).catch(() => {});

    const params = [];
    let where = `WHERE fp.is_active = TRUE AND u.status = 'active'`;
    if (branchId) {
      params.push(Number(branchId));
      where += ` AND fp.branch_id = $${params.length}`;
    }

    const plansRes = await client.query(
      `SELECT fp.*, sp.joining_date, u.created_at AS user_created_at
       FROM fee_plans fp
       JOIN users u ON u.id = fp.student_user_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       ${where}`,
      params
    );

    const allCreated = [];
    for (const plan of plansRes.rows) {
      const created = await syncCycleInvoicesForStudent(
        client,
        plan,
        plan.joining_date || plan.user_created_at,
        referenceDate
      );
      allCreated.push(...created);
    }
    return allCreated;
  });
}
