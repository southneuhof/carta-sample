import { pathToFileURL } from 'node:url'
import { eq, inArray, notInArray, sql } from 'drizzle-orm'
import { closeDb, getDb } from '../src/db'
import { invalidateIdentityCache, permissionCatalog, type PermissionCode } from '../src/identity'
import { getSignUpAuth } from '../src/routes/auth/auth'
import { excursionAlarms } from '../src/routes/(authenticated)/excursion-alarms/schema'
import { inspections } from '../src/routes/(authenticated)/inspections/schema'
import { maintenanceTicketLines, maintenanceTickets } from '../src/routes/(authenticated)/maintenance-tickets/schema'
import { permissions } from '../src/routes/(authenticated)/permissions/schema'
import { refrigerationUnits } from '../src/routes/(authenticated)/refrigeration-units/schema'
import { roleAssignments, rolePermissions, roles } from '../src/routes/(authenticated)/roles/schema'
import { storageZones } from '../src/routes/(authenticated)/storage-zones/schema'
import { temperatureReadings } from '../src/routes/(authenticated)/temperature-readings/schema'
import { users } from '../src/routes/(authenticated)/users/schema'
import { assertConnectedE2eTarget } from './e2e-target'

const seedEmail = process.env.CARTA_ADMIN_EMAIL ?? 'admin@example.com'
const seedPassword = process.env.CARTA_ADMIN_PASSWORD ?? 'demo-password'

const operationalRoles: Array<{ roleCode: string; name: string; description: string; permissionCodes: PermissionCode[] }> = [
  {
    roleCode: 'facility_technician',
    name: 'Facility Technician',
    description: 'Manage storage zones, refrigeration units, and maintenance tickets.',
    permissionCodes: [
      'read-storage-zones',
      'write-storage-zones',
      'read-refrigeration-units',
      'write-refrigeration-units',
      'read-maintenance-tickets',
      'write-maintenance-tickets',
      'export-maintenance-tickets',
    ],
  },
  {
    roleCode: 'compliance_inspector',
    name: 'Compliance Inspector',
    description: 'Log temperature readings and manage facility inspections.',
    permissionCodes: [
      'read-storage-zones',
      'read-refrigeration-units',
      'read-temperature-readings',
      'write-temperature-readings',
      'read-inspections',
      'write-inspections',
    ],
  },
  {
    roleCode: 'response_coordinator',
    name: 'Response Coordinator',
    description: 'Triage excursion alarms and coordinate maintenance response.',
    permissionCodes: [
      'read-refrigeration-units',
      'read-excursion-alarms',
      'triage-excursion-alarms',
      'read-maintenance-tickets',
      'export-maintenance-tickets',
    ],
  },
]

async function seedAuthorization() {
  const db = getDb()
  const grants = await db
    .insert(permissions)
    .values(permissionCatalog.map(([code, name, description]) => ({
      id: `permission-${code}`,
      permissionCode: code,
      name,
      description,
      active: true,
    })))
    .onConflictDoUpdate({
      target: permissions.permissionCode,
      set: { name: sql`excluded.name`, description: sql`excluded.description`, active: true },
    })
    .returning({ permissionId: permissions.id, permissionCode: permissions.permissionCode })
  await db.update(permissions).set({ active: false })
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
  await db.insert(rolePermissions)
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
      await db.insert(rolePermissions)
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
  await db.insert(roleAssignments)
    .values({ userId: user.id, roleId, active: true })
    .onConflictDoUpdate({
      target: [roleAssignments.userId, roleAssignments.roleId],
      set: { active: true, updatedAt: new Date().toISOString() },
    })
  return user.id
}

async function seedColdChainData(actorIds: { adminId: string; mayaId: string; diegoId: string; priyaId: string }) {
  const db = getDb()

  const zoneRows = [
    { id: 'zone-hq', code: 'HQ', name: 'Northgate Cold Hub', parentZoneId: null, palletCapacity: 40, active: true },
    { id: 'zone-bf-north', code: 'BF-NORTH', name: 'Blast Freezer North', parentZoneId: 'zone-hq', palletCapacity: 60, active: true },
    { id: 'zone-bf-01', code: 'BF-01', name: 'Blast Bay 01', parentZoneId: 'zone-bf-north', palletCapacity: 120, active: true },
    { id: 'zone-bf-02', code: 'BF-02', name: 'Blast Bay 02', parentZoneId: 'zone-bf-north', palletCapacity: 100, active: true },
    { id: 'zone-ch-south', code: 'CH-SOUTH', name: 'Chiller South Wing', parentZoneId: 'zone-hq', palletCapacity: 80, active: true },
    { id: 'zone-ch-01', code: 'CH-01', name: 'Chiller Room 01', parentZoneId: 'zone-ch-south', palletCapacity: 140, active: true },
    { id: 'zone-ch-02', code: 'CH-02', name: 'Chiller Room 02', parentZoneId: 'zone-ch-south', palletCapacity: 110, active: true },
    { id: 'zone-qt-empty', code: 'QT-EMPTY', name: 'Quarantine Annex', parentZoneId: 'zone-hq', palletCapacity: 25, active: true },
  ]

  for (const zone of zoneRows) {
    await db
      .insert(storageZones)
      .values({ ...zone, createdByUserId: actorIds.adminId, updatedByUserId: actorIds.adminId })
      .onConflictDoUpdate({
        target: storageZones.code,
        set: {
          name: sql`excluded.name`,
          parentZoneId: sql`excluded.parent_zone_id`,
          palletCapacity: sql`excluded.pallet_capacity`,
          active: sql`excluded.active`,
          updatedByUserId: actorIds.adminId,
        },
      })
  }

  const seededZones = await db.select({ id: storageZones.id, code: storageZones.code }).from(storageZones)
  const zoneIdByCode = new Map(seededZones.map((z) => [z.code, z.id]))

  const unitRows = [
    {
      id: 'unit-rf-101',
      code: 'RF-101',
      modelName: 'ThermoKing CryoMax 400',
      storageZoneId: zoneIdByCode.get('BF-01') ?? null,
      nextCalibrationDueDate: '2026-08-15',
      sensorTags: ['probe-core', 'door-reed', 'evap-coil'],
      specSummary: 'Manufacturer: ThermoKing | Model: CryoMax 400 | Refrigerant: R-449A | MinTempC: -30 | MaxTempC: -18 | CapacityKw: 18.5',
      status: 'online' as const,
    },
    {
      id: 'unit-rf-102',
      code: 'RF-102',
      modelName: 'ThermoKing CryoMax 400',
      storageZoneId: zoneIdByCode.get('BF-02') ?? null,
      nextCalibrationDueDate: '2026-07-01',
      sensorTags: ['probe-core', 'defrost-heater'],
      specSummary: 'Manufacturer: ThermoKing | Model: CryoMax 400 | Refrigerant: R-449A | MinTempC: -30 | MaxTempC: -18 | CapacityKw: 18.5',
      status: 'in_service' as const,
    },
    {
      id: 'unit-rf-201',
      code: 'RF-201',
      modelName: 'Carrier Transicold Vector 1550',
      storageZoneId: zoneIdByCode.get('CH-01') ?? null,
      nextCalibrationDueDate: '2026-09-30',
      sensorTags: ['ambient-air', 'return-air', 'humidity-rh'],
      specSummary: 'Manufacturer: Carrier | Model: Vector 1550 | Refrigerant: R-452A | MinTempC: 2 | MaxTempC: 8 | CapacityKw: 14.2',
      status: 'online' as const,
    },
    {
      id: 'unit-rf-202',
      code: 'RF-202',
      modelName: 'Carrier Transicold Vector 1550',
      storageZoneId: zoneIdByCode.get('CH-02') ?? null,
      nextCalibrationDueDate: '2026-10-12',
      sensorTags: ['ambient-air', 'door-reed'],
      specSummary: 'Manufacturer: Carrier | Model: Vector 1550 | Refrigerant: R-452A | MinTempC: 2 | MaxTempC: 8 | CapacityKw: 14.2',
      status: 'online' as const,
    },
    {
      id: 'unit-rf-099',
      code: 'RF-099',
      modelName: 'Bitzer Legacy Eco 220',
      storageZoneId: zoneIdByCode.get('CH-02') ?? null,
      nextCalibrationDueDate: '2025-12-01',
      sensorTags: ['legacy-probe'],
      specSummary: 'Manufacturer: Bitzer | Model: Eco 220 | Refrigerant: R-404A | MinTempC: 0 | MaxTempC: 6 | CapacityKw: 9.8',
      status: 'retired' as const,
    },
  ]

  for (const unit of unitRows) {
    await db
      .insert(refrigerationUnits)
      .values({ ...unit, createdByUserId: actorIds.adminId, updatedByUserId: actorIds.adminId })
      .onConflictDoUpdate({
        target: refrigerationUnits.code,
        set: {
          modelName: sql`excluded.model_name`,
          storageZoneId: sql`excluded.storage_zone_id`,
          nextCalibrationDueDate: sql`excluded.next_calibration_due_date`,
          sensorTags: sql`excluded.sensor_tags`,
          specSummary: sql`excluded.spec_summary`,
          status: sql`excluded.status`,
          updatedByUserId: actorIds.adminId,
        },
      })
  }

  const seededUnits = await db.select({ id: refrigerationUnits.id, code: refrigerationUnits.code }).from(refrigerationUnits)
  const unitIdByCode = new Map(seededUnits.map((u) => [u.code, u.id]))

  const alarmRows = [
    {
      id: 'alarm-202601',
      referenceCode: 'ALM-202601',
      reporterName: 'Samir Haddad',
      reporterEmail: 'samir.haddad@coldchain.local',
      reporterPhone: '+1-555-0142',
      unitCode: 'RF-201',
      resolvedUnitId: unitIdByCode.get('RF-201') ?? null,
      bayLocation: 'South Dock Bay 4',
      severity: 'critical' as const,
      summary: 'Chiller return air climbed to 11.4 C after loading dock door seal jam.',
      status: 'new' as const,
      triagedByUserId: null,
      triagedAt: null,
      dismissReason: null,
      convertedTicketId: null,
    },
    {
      id: 'alarm-202602',
      referenceCode: 'ALM-202602',
      reporterName: 'Elena Novak',
      reporterEmail: 'elena.novak@coldchain.local',
      reporterPhone: null,
      unitCode: 'RF-101',
      resolvedUnitId: unitIdByCode.get('RF-101') ?? null,
      bayLocation: 'North Blast Corridor',
      severity: 'advisory' as const,
      summary: 'Frost buildup observed near evaporator fan shroud during shift walk.',
      status: 'new' as const,
      triagedByUserId: null,
      triagedAt: null,
      dismissReason: null,
      convertedTicketId: null,
    },
    {
      id: 'alarm-202603',
      referenceCode: 'ALM-202603',
      reporterName: 'Marcus Vance',
      reporterEmail: 'marcus.vance@coldchain.local',
      reporterPhone: '+1-555-0199',
      unitCode: 'RF-102',
      resolvedUnitId: unitIdByCode.get('RF-102') ?? null,
      bayLocation: 'Blast Bay 02',
      severity: 'critical' as const,
      summary: 'Defrost cycle stalled with compressor short-cycling alarm active.',
      status: 'converted' as const,
      triagedByUserId: actorIds.priyaId,
      triagedAt: '2026-04-10T09:15:00.000Z',
      dismissReason: null,
      convertedTicketId: null,
    },
    {
      id: 'alarm-202604',
      referenceCode: 'ALM-202604',
      reporterName: 'Tessa Okafor',
      reporterEmail: 'tessa.okafor@coldchain.local',
      reporterPhone: null,
      unitCode: 'RF-202',
      resolvedUnitId: unitIdByCode.get('RF-202') ?? null,
      bayLocation: 'Chiller Room 02',
      severity: 'advisory' as const,
      summary: 'Brief alarm beep during routine pallet transfer; temperature stayed within range.',
      status: 'dismissed' as const,
      triagedByUserId: actorIds.priyaId,
      triagedAt: '2026-04-11T14:30:00.000Z',
      dismissReason: 'Confirmed normal defrost recovery with no excursion.',
      convertedTicketId: null,
    },
  ]

  for (const alarm of alarmRows) {
    await db
      .insert(excursionAlarms)
      .values(alarm)
      .onConflictDoUpdate({
        target: excursionAlarms.referenceCode,
        set: {
          reporterName: sql`excluded.reporter_name`,
          reporterEmail: sql`excluded.reporter_email`,
          reporterPhone: sql`excluded.reporter_phone`,
          unitCode: sql`excluded.unit_code`,
          resolvedUnitId: sql`excluded.resolved_unit_id`,
          bayLocation: sql`excluded.bay_location`,
          severity: sql`excluded.severity`,
          summary: sql`excluded.summary`,
          status: sql`excluded.status`,
          triagedByUserId: sql`excluded.triaged_by_user_id`,
          triagedAt: sql`excluded.triaged_at`,
          dismissReason: sql`excluded.dismiss_reason`,
        },
      })
  }

  const seededAlarms = await db.select({ id: excursionAlarms.id, referenceCode: excursionAlarms.referenceCode }).from(excursionAlarms)
  const alarmIdByCode = new Map(seededAlarms.map((a) => [a.referenceCode, a.id]))

  const ticketSpecs = [
    {
      id: 'ticket-mt-2026-001',
      ticketNumber: 'MT-2026-001',
      unitId: unitIdByCode.get('RF-102')!,
      title: 'Replace defrost heater relay and sensor harness',
      status: 'open' as const,
      notes: 'Unit isolated in Blast Bay 02 pending relay swap.',
      sourceAlarmId: null,
      closedAt: null,
      lines: [
        { sortOrder: 0, description: 'Defrost heater relay assembly', quantity: 2, unitPriceCents: 14500 },
        { sortOrder: 1, description: 'Certified technician labor (hours)', quantity: 3, unitPriceCents: 12000 },
      ],
    },
    {
      id: 'ticket-mt-2026-002',
      ticketNumber: 'MT-2026-002',
      unitId: unitIdByCode.get('RF-101')!,
      title: 'Quarterly condenser coil wash and fan balance',
      status: 'draft' as const,
      notes: 'Scheduled for next weekend maintenance window.',
      sourceAlarmId: null,
      closedAt: null,
      lines: [
        { sortOrder: 0, description: 'Preventive coil cleaning kit', quantity: 1, unitPriceCents: 8500 },
      ],
    },
    {
      id: 'ticket-mt-2026-003',
      ticketNumber: 'MT-2026-003',
      unitId: unitIdByCode.get('RF-201')!,
      title: 'Door gasket replacement and air curtain alignment',
      status: 'completed' as const,
      notes: 'Verified tight seal and stable 4.2 C return air.',
      sourceAlarmId: null,
      closedAt: '2026-04-08T16:45:00.000Z',
      lines: [
        { sortOrder: 0, description: 'EPDM insulated door gasket', quantity: 1, unitPriceCents: 21000 },
        { sortOrder: 1, description: 'Installation labor (hours)', quantity: 2, unitPriceCents: 11500 },
      ],
    },
    {
      id: 'ticket-mt-2026-004',
      ticketNumber: 'MT-2026-004',
      unitId: unitIdByCode.get('RF-202')!,
      title: 'Duplicate probe calibration request',
      status: 'cancelled' as const,
      notes: 'Cancelled because calibration was already logged under annual inspection.',
      sourceAlarmId: null,
      closedAt: '2026-04-09T11:00:00.000Z',
      lines: [
        { sortOrder: 0, description: 'Calibration bench fee', quantity: 1, unitPriceCents: 9500 },
      ],
    },
    {
      id: 'ticket-mt-2026-005',
      ticketNumber: 'MT-2026-005',
      unitId: unitIdByCode.get('RF-102')!,
      title: '[Alarm ALM-202603] RF-102 (critical)',
      status: 'draft' as const,
      notes: 'Reporter: Marcus Vance (marcus.vance@coldchain.local, +1-555-0199) | Bay: Blast Bay 02 | Defrost cycle stalled with compressor short-cycling alarm active.',
      sourceAlarmId: alarmIdByCode.get('ALM-202603') ?? null,
      closedAt: null,
      lines: [],
    },
  ]

  for (const spec of ticketSpecs) {
    const totalCostCents = spec.lines.reduce((sum, line) => sum + line.quantity * line.unitPriceCents, 0)
    const [ticket] = await db
      .insert(maintenanceTickets)
      .values({
        id: spec.id,
        ticketNumber: spec.ticketNumber,
        unitId: spec.unitId,
        title: spec.title,
        status: spec.status,
        notes: spec.notes,
        totalCostCents,
        sourceAlarmId: spec.sourceAlarmId,
        closedAt: spec.closedAt,
        createdByUserId: actorIds.adminId,
        updatedByUserId: actorIds.adminId,
      })
      .onConflictDoUpdate({
        target: maintenanceTickets.ticketNumber,
        set: {
          unitId: sql`excluded.unit_id`,
          title: sql`excluded.title`,
          status: sql`excluded.status`,
          notes: sql`excluded.notes`,
          totalCostCents: sql`excluded.total_cost_cents`,
          sourceAlarmId: sql`excluded.source_alarm_id`,
          closedAt: sql`excluded.closed_at`,
          updatedByUserId: actorIds.adminId,
        },
      })
      .returning({ id: maintenanceTickets.id })

    await db.delete(maintenanceTicketLines).where(eq(maintenanceTicketLines.ticketId, ticket.id))
    if (spec.lines.length > 0) {
      await db.insert(maintenanceTicketLines).values(
        spec.lines.map((line) => ({
          ticketId: ticket.id,
          sortOrder: line.sortOrder,
          description: line.description,
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          lineTotalCents: line.quantity * line.unitPriceCents,
          createdByUserId: actorIds.adminId,
          updatedByUserId: actorIds.adminId,
        })),
      )
    }

    if (spec.ticketNumber === 'MT-2026-005' && spec.sourceAlarmId) {
      await db.update(excursionAlarms).set({ convertedTicketId: ticket.id }).where(eq(excursionAlarms.id, spec.sourceAlarmId))
    }
  }

  const readingRows = [
    {
      id: 'reading-rf101-1',
      unitId: unitIdByCode.get('RF-101')!,
      sequenceNumber: 1,
      temperatureC: '-21.40',
      isExcursion: false,
      notes: 'Morning core probe verification.',
      recordedAt: '2026-04-12T06:00:00.000Z',
      voidedAt: null,
      voidedByUserId: null,
      voidReason: null,
    },
    {
      id: 'reading-rf101-2',
      unitId: unitIdByCode.get('RF-101')!,
      sequenceNumber: 2,
      temperatureC: '-28.50',
      isExcursion: true,
      notes: 'Entered with wrong probe channel.',
      recordedAt: '2026-04-12T10:00:00.000Z',
      voidedAt: '2026-04-12T10:15:00.000Z',
      voidedByUserId: actorIds.mayaId,
      voidReason: 'Probe was still calibrating in dry ice bath.',
    },
    {
      id: 'reading-rf101-3',
      unitId: unitIdByCode.get('RF-101')!,
      sequenceNumber: 3,
      temperatureC: '-20.80',
      isExcursion: false,
      notes: 'Recheck after probe stabilization.',
      recordedAt: '2026-04-12T10:20:00.000Z',
      voidedAt: null,
      voidedByUserId: null,
      voidReason: null,
    },
    {
      id: 'reading-rf102-1',
      unitId: unitIdByCode.get('RF-102')!,
      sequenceNumber: 1,
      temperatureC: '-22.10',
      isExcursion: false,
      notes: 'Baseline before defrost cycle.',
      recordedAt: '2026-04-12T07:00:00.000Z',
      voidedAt: null,
      voidedByUserId: null,
      voidReason: null,
    },
    {
      id: 'reading-rf102-2',
      unitId: unitIdByCode.get('RF-102')!,
      sequenceNumber: 2,
      temperatureC: '10.60',
      isExcursion: true,
      notes: 'Excursion during stalled defrost relay.',
      recordedAt: '2026-04-12T11:30:00.000Z',
      voidedAt: null,
      voidedByUserId: null,
      voidReason: null,
    },
    {
      id: 'reading-rf201-1',
      unitId: unitIdByCode.get('RF-201')!,
      sequenceNumber: 1,
      temperatureC: '4.10',
      isExcursion: false,
      notes: 'Normal chilled storage check.',
      recordedAt: '2026-04-12T08:00:00.000Z',
      voidedAt: null,
      voidedByUserId: null,
      voidReason: null,
    },
    {
      id: 'reading-rf201-2',
      unitId: unitIdByCode.get('RF-201')!,
      sequenceNumber: 2,
      temperatureC: '11.40',
      isExcursion: true,
      notes: 'High return air following dock door jam.',
      recordedAt: '2026-04-12T13:15:00.000Z',
      voidedAt: null,
      voidedByUserId: null,
      voidReason: null,
    },
  ]

  for (const reading of readingRows) {
    await db
      .insert(temperatureReadings)
      .values({ ...reading, createdByUserId: actorIds.mayaId, updatedByUserId: actorIds.mayaId })
      .onConflictDoUpdate({
        target: [temperatureReadings.unitId, temperatureReadings.sequenceNumber],
        set: {
          temperatureC: sql`excluded.temperature_c`,
          isExcursion: sql`excluded.is_excursion`,
          notes: sql`excluded.notes`,
          recordedAt: sql`excluded.recorded_at`,
          voidedAt: sql`excluded.voided_at`,
          voidedByUserId: sql`excluded.voided_by_user_id`,
          voidReason: sql`excluded.void_reason`,
        },
      })
  }

  const inspectionRows = [
    {
      id: 'insp-scheduled-rf101',
      unitId: unitIdByCode.get('RF-101')!,
      inspectorUserId: actorIds.mayaId,
      startsAt: '2026-05-10T09:00:00.000Z',
      endsAt: '2026-05-10T10:30:00.000Z',
      checklistNotes: 'Verify blast freezer probe calibration and door seal integrity.',
      status: 'scheduled' as const,
    },
    {
      id: 'insp-scheduled-rf201',
      unitId: unitIdByCode.get('RF-201')!,
      inspectorUserId: actorIds.diegoId,
      startsAt: '2026-05-10T11:00:00.000Z',
      endsAt: '2026-05-10T12:30:00.000Z',
      checklistNotes: 'Post-excursion chiller return air audit.',
      status: 'scheduled' as const,
    },
    {
      id: 'insp-completed-rf202',
      unitId: unitIdByCode.get('RF-202')!,
      inspectorUserId: actorIds.mayaId,
      startsAt: '2026-04-05T14:00:00.000Z',
      endsAt: '2026-04-05T15:00:00.000Z',
      checklistNotes: 'All sensors within tolerance; logbook signed.',
      status: 'completed' as const,
    },
    {
      id: 'insp-cancelled-rf102',
      unitId: unitIdByCode.get('RF-102')!,
      inspectorUserId: actorIds.diegoId,
      startsAt: '2026-04-14T08:00:00.000Z',
      endsAt: '2026-04-14T09:00:00.000Z',
      checklistNotes: 'Deferred while unit is in service for relay replacement.',
      status: 'cancelled' as const,
    },
  ]

  await db.delete(inspections).where(inArray(inspections.id, inspectionRows.map((i) => i.id)))
  await db.insert(inspections).values(
    inspectionRows.map((row) => ({
      ...row,
      createdByUserId: actorIds.adminId,
      updatedByUserId: actorIds.adminId,
    })),
  )
}

export async function seedDatabase(e2e = false) {
  if (e2e) await assertConnectedE2eTarget()
  const roleIds = await seedAuthorization()
  const adminId = await ensureUser('Carta Administrator', seedEmail, seedPassword, roleIds.get('administrator')!)
  const mayaId = await ensureUser('Maya Chen', 'maya.chen@coldchain.local', seedPassword, roleIds.get('compliance_inspector')!)
  const diegoId = await ensureUser('Diego Ramos', 'diego.ramos@coldchain.local', seedPassword, roleIds.get('facility_technician')!)
  const priyaId = await ensureUser('Priya Patel', 'priya.patel@coldchain.local', seedPassword, roleIds.get('response_coordinator')!)
  await seedColdChainData({ adminId, mayaId, diegoId, priyaId })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await seedDatabase(process.argv.includes('--e2e')).finally(closeDb)
}
