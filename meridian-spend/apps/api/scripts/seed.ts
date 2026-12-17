import { pathToFileURL } from 'node:url'
import { eq, notInArray, sql } from 'drizzle-orm'
import { closeDb, getDb } from '../src/db'
import { invalidateIdentityCache, permissionCatalog, type PermissionCode } from '../src/identity'
import { getSignUpAuth } from '../src/routes/auth/auth'
import { departments } from '../src/routes/(authenticated)/departments/schema'
import { permissions } from '../src/routes/(authenticated)/permissions/schema'
import { purchaseRequestLines, purchaseRequests } from '../src/routes/(authenticated)/purchase-requests/schema'
import { roleAssignments, rolePermissions, roles } from '../src/routes/(authenticated)/roles/schema'
import { users } from '../src/routes/(authenticated)/users/schema'
import { vendorBills } from '../src/routes/(authenticated)/vendor-bills/schema'
import { vendors } from '../src/routes/(authenticated)/vendors/schema'
import { assertConnectedE2eTarget } from './e2e-target'

const seedEmail = process.env.CARTA_ADMIN_EMAIL ?? 'admin@example.com'
const seedPassword = process.env.CARTA_ADMIN_PASSWORD ?? 'demo-password'

const operationalRoles: Array<{ roleCode: string; name: string; description: string; permissionCodes: PermissionCode[] }> = [
  {
    roleCode: 'requester',
    name: 'Requester',
    description: 'Create, edit, and submit department purchase requests.',
    permissionCodes: [
      'read-departments',
      'read-vendors',
      'read-purchase-requests',
      'write-purchase-requests',
    ],
  },
  {
    roleCode: 'department_manager',
    name: 'Department Manager',
    description: 'Review department spend and approve purchase requests up to $5,000.',
    permissionCodes: [
      'read-departments',
      'read-vendors',
      'read-purchase-requests',
      'write-purchase-requests',
      'approve-purchase-requests',
      'read-vendor-bills',
    ],
  },
  {
    roleCode: 'finance_controller',
    name: 'Finance Controller',
    description: 'Manage budgets, approve high-value requests, post vendor bills, and export payables.',
    permissionCodes: [
      'read-departments',
      'write-departments',
      'read-vendors',
      'write-vendors',
      'read-purchase-requests',
      'approve-purchase-requests',
      'approve-high-value-requests',
      'read-vendor-bills',
      'write-vendor-bills',
      'post-vendor-bills',
      'export-vendor-bills',
    ],
  },
]

async function seedAuthorization() {
  const db = getDb()
  const grants = await db
    .insert(permissions)
    .values(
      permissionCatalog.map(([code, name, description]) => ({
        id: `permission-${code}`,
        permissionCode: code,
        name,
        description,
        active: true,
      })),
    )
    .onConflictDoUpdate({
      target: permissions.permissionCode,
      set: { name: sql`excluded.name`, description: sql`excluded.description`, active: true },
    })
    .returning({ permissionId: permissions.id, permissionCode: permissions.permissionCode })

  await db
    .update(permissions)
    .set({ active: false })
    .where(notInArray(permissions.permissionCode, permissionCatalog.map(([code]) => code)))

  const permissionIdByCode = new Map(grants.map((g) => [g.permissionCode, g.permissionId]))

  const [adminRole] = await db
    .insert(roles)
    .values({ roleCode: 'administrator', name: 'Administrator', description: 'Full system administration.', active: true })
    .onConflictDoUpdate({
      target: roles.roleCode,
      set: { name: sql`excluded.name`, description: sql`excluded.description`, active: true },
    })
    .returning({ id: roles.id })

  await db.update(rolePermissions).set({ active: false }).where(eq(rolePermissions.roleId, adminRole.id))
  await db
    .insert(rolePermissions)
    .values(grants.map(({ permissionId }) => ({ roleId: adminRole.id, permissionId, active: true })))
    .onConflictDoUpdate({ target: [rolePermissions.roleId, rolePermissions.permissionId], set: { active: true } })

  const roleIdsByCode = new Map<string, string>([['administrator', adminRole.id]])

  for (const spec of operationalRoles) {
    const [role] = await db
      .insert(roles)
      .values({ roleCode: spec.roleCode, name: spec.name, description: spec.description, active: true })
      .onConflictDoUpdate({
        target: roles.roleCode,
        set: { name: sql`excluded.name`, description: sql`excluded.description`, active: true },
      })
      .returning({ id: roles.id })
    roleIdsByCode.set(spec.roleCode, role.id)

    await db.update(rolePermissions).set({ active: false }).where(eq(rolePermissions.roleId, role.id))
    const rolePermRows = spec.permissionCodes
      .map((code) => permissionIdByCode.get(code))
      .filter((id): id is string => Boolean(id))
      .map((permissionId) => ({ roleId: role.id, permissionId, active: true }))
    if (rolePermRows.length > 0) {
      await db
        .insert(rolePermissions)
        .values(rolePermRows)
        .onConflictDoUpdate({ target: [rolePermissions.roleId, rolePermissions.permissionId], set: { active: true } })
    }
  }

  invalidateIdentityCache()
  return roleIdsByCode
}

async function ensureUser(name: string, email: string, password: string, roleId: string) {
  const db = getDb()
  let user = (await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1))[0]
  if (!user) {
    const result = await getSignUpAuth().api.signUpEmail({
      body: { name, email, password },
    })
    if (!result.user?.id) throw new Error(`User creation failed for ${email}.`)
    user = { id: result.user.id }
  }
  await db.update(users).set({ name, statusCode: 'active' }).where(eq(users.id, user.id))
  await db
    .insert(roleAssignments)
    .values({ userId: user.id, roleId, active: true })
    .onConflictDoUpdate({
      target: [roleAssignments.userId, roleAssignments.roleId],
      set: { active: true, updatedAt: new Date().toISOString() },
    })
  return user.id
}

async function seedMeridianData(actorIds: { adminId: string; alexId: string; hannahId: string; kenjiId: string }) {
  const db = getDb()

  const departmentRows = [
    {
      id: 'dept-eng',
      code: 'ENG',
      name: 'Platform Engineering',
      costCenter: 'CC-1100',
      annualBudgetCents: 6_500_000,
      managerUserId: actorIds.hannahId,
      active: true,
    },
    {
      id: 'dept-ops',
      code: 'OPS',
      name: 'Workplace Operations',
      costCenter: 'CC-2100',
      annualBudgetCents: 4_800_000,
      managerUserId: actorIds.hannahId,
      active: true,
    },
    {
      id: 'dept-mkt',
      code: 'MKT',
      name: 'Growth Marketing',
      costCenter: 'CC-3100',
      annualBudgetCents: 3_600_000,
      managerUserId: actorIds.hannahId,
      active: true,
    },
    {
      id: 'dept-des',
      code: 'DES',
      name: 'Product Design',
      costCenter: 'CC-4100',
      annualBudgetCents: 2_400_000,
      managerUserId: actorIds.hannahId,
      active: true,
    },
    {
      id: 'dept-fin',
      code: 'FIN',
      name: 'Corporate Finance',
      costCenter: 'CC-5100',
      annualBudgetCents: 3_000_000,
      managerUserId: actorIds.kenjiId,
      active: true,
    },
  ]

  for (const dept of departmentRows) {
    await db
      .insert(departments)
      .values({ ...dept, createdByUserId: actorIds.adminId, updatedByUserId: actorIds.adminId })
      .onConflictDoUpdate({
        target: departments.code,
        set: {
          name: sql`excluded.name`,
          costCenter: sql`excluded.cost_center`,
          annualBudgetCents: sql`excluded.annual_budget_cents`,
          managerUserId: sql`excluded.manager_user_id`,
          active: sql`excluded.active`,
          updatedByUserId: actorIds.adminId,
        },
      })
  }

  const seededDepartments = await db.select({ id: departments.id, code: departments.code }).from(departments)
  const deptIdByCode = new Map(seededDepartments.map((d) => [d.code, d.id]))

  const vendorRows = [
    {
      id: 'vend-cloudscale',
      code: 'VND-101',
      name: 'CloudScale Infrastructure',
      category: 'software' as const,
      paymentTermsDays: 30,
      contactName: 'Nadia Okafor',
      contactEmail: 'billing@cloudscale.example',
      taxId: 'US-84-3910421',
      active: true,
    },
    {
      id: 'vend-foundry',
      code: 'VND-102',
      name: 'Foundry Workstations',
      category: 'hardware' as const,
      paymentTermsDays: 45,
      contactName: 'Devon Morales',
      contactEmail: 'orders@foundryhw.example',
      taxId: 'US-72-9182304',
      active: true,
    },
    {
      id: 'vend-northstar',
      code: 'VND-103',
      name: 'Northstar Advisory Group',
      category: 'services' as const,
      paymentTermsDays: 30,
      contactName: 'Claire Bennett',
      contactEmail: 'ar@northstar-adv.example',
      taxId: 'US-61-4429180',
      active: true,
    },
    {
      id: 'vend-harbor',
      code: 'VND-104',
      name: 'Harbor Building Systems',
      category: 'facilities' as const,
      paymentTermsDays: 30,
      contactName: 'Tomasz Kowalski',
      contactEmail: 'dispatch@harborbuild.example',
      taxId: 'US-55-7741029',
      active: true,
    },
    {
      id: 'vend-swiftline',
      code: 'VND-105',
      name: 'SwiftLine Freight & Courier',
      category: 'logistics' as const,
      paymentTermsDays: 15,
      contactName: 'Mei-Ling Zhou',
      contactEmail: 'accounts@swiftline.example',
      taxId: 'US-39-2209815',
      active: true,
    },
    {
      id: 'vend-vectra',
      code: 'VND-106',
      name: 'Vectra Creative Studio',
      category: 'software' as const,
      paymentTermsDays: 30,
      contactName: 'Owen Gallagher',
      contactEmail: 'finance@vectrastudio.example',
      taxId: 'US-47-6632018',
      active: true,
    },
  ]

  for (const vend of vendorRows) {
    await db
      .insert(vendors)
      .values({ ...vend, createdByUserId: actorIds.adminId, updatedByUserId: actorIds.adminId })
      .onConflictDoUpdate({
        target: vendors.code,
        set: {
          name: sql`excluded.name`,
          category: sql`excluded.category`,
          paymentTermsDays: sql`excluded.payment_terms_days`,
          contactName: sql`excluded.contact_name`,
          contactEmail: sql`excluded.contact_email`,
          taxId: sql`excluded.tax_id`,
          active: sql`excluded.active`,
          updatedByUserId: actorIds.adminId,
        },
      })
  }

  const seededVendors = await db.select({ id: vendors.id, code: vendors.code }).from(vendors)
  const vendorIdByCode = new Map(seededVendors.map((v) => [v.code, v.id]))

  const requestSpecs = [
    {
      id: 'pr-2026-001',
      requestNumber: 'PR-2026-001',
      departmentId: deptIdByCode.get('DES')!,
      vendorId: vendorIdByCode.get('VND-106')!,
      requesterUserId: actorIds.alexId,
      title: 'Annual prototyping seats for product design team',
      justification: 'Renewal for 6 core product designers plus prototype handoff add-on.',
      neededByDate: '2026-07-10',
      status: 'draft' as const,
      approvedByUserId: null,
      approvedAt: null,
      decisionNote: null,
      lines: [
        { sortOrder: 0, description: 'Vectra Enterprise Seat (Annual)', quantity: 6, unitPriceCents: 42_000 },
        { sortOrder: 1, description: 'Design Token Sync Add-On', quantity: 1, unitPriceCents: 38_000 },
      ],
    },
    {
      id: 'pr-2026-002',
      requestNumber: 'PR-2026-002',
      departmentId: deptIdByCode.get('OPS')!,
      vendorId: vendorIdByCode.get('VND-105')!,
      requesterUserId: actorIds.alexId,
      title: 'Regional trade show booth freight and return courier',
      justification: 'Two-way insured crate transport for Q3 customer summit.',
      neededByDate: '2026-06-25',
      status: 'submitted' as const,
      approvedByUserId: null,
      approvedAt: null,
      decisionNote: null,
      lines: [
        { sortOrder: 0, description: 'Outbound insulated crate freight', quantity: 2, unitPriceCents: 115_000 },
        { sortOrder: 1, description: 'Return expedited courier & liftgate', quantity: 1, unitPriceCents: 115_000 },
      ],
    },
    {
      id: 'pr-2026-003',
      requestNumber: 'PR-2026-003',
      departmentId: deptIdByCode.get('ENG')!,
      vendorId: vendorIdByCode.get('VND-102')!,
      requesterUserId: actorIds.alexId,
      title: 'Build cluster workstations for CI runner refresh',
      justification: 'Replace four aging build nodes causing release queue bottlenecks.',
      neededByDate: '2026-07-05',
      status: 'submitted' as const,
      approvedByUserId: null,
      approvedAt: null,
      decisionNote: null,
      lines: [
        { sortOrder: 0, description: 'Foundry Rack Node 64-Core', quantity: 4, unitPriceCents: 320_000 },
        { sortOrder: 1, description: '3-Year Next-Day Hardware Warranty', quantity: 4, unitPriceCents: 50_000 },
      ],
    },
    {
      id: 'pr-2026-004',
      requestNumber: 'PR-2026-004',
      departmentId: deptIdByCode.get('MKT')!,
      vendorId: vendorIdByCode.get('VND-103')!,
      requesterUserId: actorIds.alexId,
      title: 'Q3 brand positioning research sprint',
      justification: 'Customer interviews and competitive messaging benchmark before Q4 launch.',
      neededByDate: '2026-06-30',
      status: 'approved' as const,
      approvedByUserId: actorIds.kenjiId,
      approvedAt: '2026-05-18T14:20:00.000Z',
      decisionNote: 'Approved within Q3 growth allocation.',
      lines: [
        { sortOrder: 0, description: 'Executive buyer interviews (12 sessions)', quantity: 12, unitPriceCents: 45_000 },
        { sortOrder: 1, description: 'Synthesis report and workshop', quantity: 1, unitPriceCents: 240_000 },
      ],
    },
    {
      id: 'pr-2026-005',
      requestNumber: 'PR-2026-005',
      departmentId: deptIdByCode.get('OPS')!,
      vendorId: vendorIdByCode.get('VND-104')!,
      requesterUserId: actorIds.alexId,
      title: 'Executive lounge acoustic wall panel upgrade',
      justification: 'Reduce reverberation in West Annex briefing room.',
      neededByDate: '2026-06-15',
      status: 'rejected' as const,
      approvedByUserId: actorIds.hannahId,
      approvedAt: '2026-05-12T10:05:00.000Z',
      decisionNote: 'Defer to Q4 office refresh budget after lease renewal.',
      lines: [
        { sortOrder: 0, description: 'Custom walnut acoustic baffles', quantity: 8, unitPriceCents: 48_000 },
      ],
    },
    {
      id: 'pr-2026-006',
      requestNumber: 'PR-2026-006',
      departmentId: deptIdByCode.get('ENG')!,
      vendorId: vendorIdByCode.get('VND-101')!,
      requesterUserId: actorIds.alexId,
      title: 'Production observability and log retention capacity',
      justification: 'Reserved annual commit for multi-region Kubernetes telemetry.',
      neededByDate: '2026-04-01',
      status: 'billed' as const,
      approvedByUserId: actorIds.kenjiId,
      approvedAt: '2026-03-22T16:10:00.000Z',
      decisionNote: 'Annual committed spend approved.',
      lines: [
        { sortOrder: 0, description: 'CloudScale Telemetry Enterprise Pack', quantity: 1, unitPriceCents: 1_850_000 },
        { sortOrder: 1, description: 'Dedicated Ingestion Relay', quantity: 2, unitPriceCents: 225_000 },
      ],
    },
    {
      id: 'pr-2026-007',
      requestNumber: 'PR-2026-007',
      departmentId: deptIdByCode.get('FIN')!,
      vendorId: vendorIdByCode.get('VND-103')!,
      requesterUserId: actorIds.hannahId,
      title: 'SOC 2 Type II readiness and controls audit',
      justification: 'External assurance review required for enterprise procurement.',
      neededByDate: '2026-05-01',
      status: 'billed' as const,
      approvedByUserId: actorIds.kenjiId,
      approvedAt: '2026-04-08T11:30:00.000Z',
      decisionNote: 'Required annual compliance engagement.',
      lines: [
        { sortOrder: 0, description: 'Controls walkthrough & gap analysis', quantity: 1, unitPriceCents: 950_000 },
        { sortOrder: 1, description: 'Attestation report package', quantity: 1, unitPriceCents: 450_000 },
      ],
    },
  ]

  for (const spec of requestSpecs) {
    const totalAmountCents = spec.lines.reduce((sum, line) => sum + line.quantity * line.unitPriceCents, 0)
    const [request] = await db
      .insert(purchaseRequests)
      .values({
        id: spec.id,
        requestNumber: spec.requestNumber,
        departmentId: spec.departmentId,
        vendorId: spec.vendorId,
        requesterUserId: spec.requesterUserId,
        title: spec.title,
        justification: spec.justification,
        neededByDate: spec.neededByDate,
        status: spec.status,
        totalAmountCents,
        approvedByUserId: spec.approvedByUserId,
        approvedAt: spec.approvedAt,
        decisionNote: spec.decisionNote,
        createdByUserId: spec.requesterUserId,
        updatedByUserId: actorIds.adminId,
      })
      .onConflictDoUpdate({
        target: purchaseRequests.requestNumber,
        set: {
          departmentId: sql`excluded.department_id`,
          vendorId: sql`excluded.vendor_id`,
          requesterUserId: sql`excluded.requester_user_id`,
          title: sql`excluded.title`,
          justification: sql`excluded.justification`,
          neededByDate: sql`excluded.needed_by_date`,
          status: sql`excluded.status`,
          totalAmountCents: sql`excluded.total_amount_cents`,
          approvedByUserId: sql`excluded.approved_by_user_id`,
          approvedAt: sql`excluded.approved_at`,
          decisionNote: sql`excluded.decision_note`,
          updatedByUserId: actorIds.adminId,
        },
      })
      .returning({ id: purchaseRequests.id })

    await db.delete(purchaseRequestLines).where(eq(purchaseRequestLines.requestId, request.id))
    if (spec.lines.length > 0) {
      await db.insert(purchaseRequestLines).values(
        spec.lines.map((line) => ({
          requestId: request.id,
          sortOrder: line.sortOrder,
          description: line.description,
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          lineTotalCents: line.quantity * line.unitPriceCents,
          createdByUserId: spec.requesterUserId,
          updatedByUserId: actorIds.adminId,
        })),
      )
    }
  }

  const seededRequests = await db.select({ id: purchaseRequests.id, requestNumber: purchaseRequests.requestNumber }).from(purchaseRequests)
  const requestIdByNumber = new Map(seededRequests.map((r) => [r.requestNumber, r.id]))

  const billRows = [
    {
      id: 'bill-2026-001',
      billNumber: 'BILL-2026-001',
      vendorId: vendorIdByCode.get('VND-101')!,
      departmentId: deptIdByCode.get('ENG')!,
      sourceRequestId: requestIdByNumber.get('PR-2026-006') ?? null,
      invoiceDate: '2026-04-02',
      dueDate: '2026-05-02',
      amountCents: 2_300_000,
      status: 'paid' as const,
      postedAt: '2026-04-03T09:15:00.000Z',
      paidAt: '2026-04-28T15:40:00.000Z',
      notes: 'Converted from PR-2026-006: Annual CloudScale telemetry pack.',
    },
    {
      id: 'bill-2026-002',
      billNumber: 'BILL-2026-002',
      vendorId: vendorIdByCode.get('VND-103')!,
      departmentId: deptIdByCode.get('FIN')!,
      sourceRequestId: requestIdByNumber.get('PR-2026-007') ?? null,
      invoiceDate: '2026-05-04',
      dueDate: '2026-06-03',
      amountCents: 1_400_000,
      status: 'posted' as const,
      postedAt: '2026-05-06T10:30:00.000Z',
      paidAt: null,
      notes: 'Converted from PR-2026-007: SOC 2 Type II readiness engagement.',
    },
    {
      id: 'bill-2026-003',
      billNumber: 'BILL-2026-003',
      vendorId: vendorIdByCode.get('VND-104')!,
      departmentId: deptIdByCode.get('OPS')!,
      sourceRequestId: null,
      invoiceDate: '2026-03-15',
      dueDate: '2026-04-14',
      amountCents: 1_650_000,
      status: 'paid' as const,
      postedAt: '2026-03-16T11:00:00.000Z',
      paidAt: '2026-04-10T13:20:00.000Z',
      notes: 'Q1 headquarters HVAC service and badge access maintenance.',
    },
    {
      id: 'bill-2026-004',
      billNumber: 'BILL-2026-004',
      vendorId: vendorIdByCode.get('VND-106')!,
      departmentId: deptIdByCode.get('MKT')!,
      sourceRequestId: null,
      invoiceDate: '2026-05-12',
      dueDate: '2026-06-11',
      amountCents: 890_000,
      status: 'posted' as const,
      postedAt: '2026-05-14T16:05:00.000Z',
      paidAt: null,
      notes: 'Spring product launch campaign motion graphics and collateral.',
    },
    {
      id: 'bill-2026-005',
      billNumber: 'BILL-2026-005',
      vendorId: vendorIdByCode.get('VND-102')!,
      departmentId: deptIdByCode.get('DES')!,
      sourceRequestId: null,
      invoiceDate: '2026-02-20',
      dueDate: '2026-04-06',
      amountCents: 740_000,
      status: 'paid' as const,
      postedAt: '2026-02-21T08:45:00.000Z',
      paidAt: '2026-03-29T17:10:00.000Z',
      notes: 'Color-calibrated 32-inch reference displays for design studio.',
    },
    {
      id: 'bill-2026-006',
      billNumber: 'BILL-2026-006',
      vendorId: vendorIdByCode.get('VND-105')!,
      departmentId: deptIdByCode.get('OPS')!,
      sourceRequestId: null,
      invoiceDate: '2026-05-22',
      dueDate: '2026-06-06',
      amountCents: 315_000,
      status: 'draft' as const,
      postedAt: null,
      paidAt: null,
      notes: 'May inter-office equipment courier shipments pending receipt check.',
    },
  ]

  for (const bill of billRows) {
    await db
      .insert(vendorBills)
      .values({ ...bill, createdByUserId: actorIds.kenjiId, updatedByUserId: actorIds.kenjiId })
      .onConflictDoUpdate({
        target: vendorBills.billNumber,
        set: {
          vendorId: sql`excluded.vendor_id`,
          departmentId: sql`excluded.department_id`,
          sourceRequestId: sql`excluded.source_request_id`,
          invoiceDate: sql`excluded.invoice_date`,
          dueDate: sql`excluded.due_date`,
          amountCents: sql`excluded.amount_cents`,
          status: sql`excluded.status`,
          postedAt: sql`excluded.posted_at`,
          paidAt: sql`excluded.paid_at`,
          notes: sql`excluded.notes`,
          updatedByUserId: actorIds.kenjiId,
        },
      })
  }
}

export async function seedDatabase(e2e = false) {
  if (e2e) await assertConnectedE2eTarget()
  const roleIds = await seedAuthorization()
  const adminId = await ensureUser('Carta Administrator', seedEmail, seedPassword, roleIds.get('administrator')!)
  const alexId = await ensureUser('Alex Rivera', 'alex.rivera@meridian.local', seedPassword, roleIds.get('requester')!)
  const hannahId = await ensureUser('Hannah Brooks', 'hannah.brooks@meridian.local', seedPassword, roleIds.get('department_manager')!)
  const kenjiId = await ensureUser('Kenji Sato', 'kenji.sato@meridian.local', seedPassword, roleIds.get('finance_controller')!)
  await seedMeridianData({ adminId, alexId, hannahId, kenjiId })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await seedDatabase(process.argv.includes('--e2e')).finally(closeDb)
}
