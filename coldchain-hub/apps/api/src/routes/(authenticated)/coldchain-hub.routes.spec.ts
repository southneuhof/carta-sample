import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { eq, inArray } from 'drizzle-orm'
import { app } from '../../app'
import { closeDb, getDb } from '../../db'
import { cleanupSessions, createSystemSession, testId as id } from '../../testing/session'
import { excursionAlarms } from './excursion-alarms/schema'
import { inspections } from './inspections/schema'
import { maintenanceTickets } from './maintenance-tickets/schema'
import { refrigerationUnits } from './refrigeration-units/schema'
import { storageZones } from './storage-zones/schema'
import { temperatureReadings } from './temperature-readings/schema'

function req(method: string, path: string, cookie?: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
}

describe('coldchain hub routes', () => {
  const createdZoneIds: string[] = []
  const createdUnitIds: string[] = []
  const createdTicketIds: string[] = []
  const createdAlarmIds: string[] = []
  const createdInspectionIds: string[] = []

  afterEach(async () => {
    const db = getDb()
    if (createdInspectionIds.length) {
      await db.delete(inspections).where(inArray(inspections.id, createdInspectionIds.splice(0)))
    }
    if (createdTicketIds.length) {
      await db.delete(maintenanceTickets).where(inArray(maintenanceTickets.id, createdTicketIds.splice(0)))
    }
    if (createdAlarmIds.length) {
      await db.delete(excursionAlarms).where(inArray(excursionAlarms.id, createdAlarmIds.splice(0)))
    }
    if (createdUnitIds.length) {
      await db.delete(temperatureReadings).where(inArray(temperatureReadings.unitId, createdUnitIds))
      await db.delete(refrigerationUnits).where(inArray(refrigerationUnits.id, createdUnitIds.splice(0)))
    }
    if (createdZoneIds.length) {
      await db.delete(storageZones).where(inArray(storageZones.id, createdZoneIds.splice(0)))
    }
    await cleanupSessions()
  })

  afterAll(closeDb)

  it('enforces storage zone hierarchy cycles, rollups, and guarded deletion', async () => {
    const session = await createSystemSession(['read-storage-zones', 'write-storage-zones', 'write-refrigeration-units'])

    const rootRes = await req('POST', '/storage-zones/create', session.cookie, {
      code: `ZROOT-${id('a').slice(0, 6)}`,
      name: 'Test Root',
      palletCapacity: 50,
    })
    expect(rootRes.status).toBe(201)
    const root = (await rootRes.json()).data
    createdZoneIds.push(root.id)

    const childRes = await req('POST', '/storage-zones/create', session.cookie, {
      code: `ZCHILD-${id('b').slice(0, 6)}`,
      name: 'Test Child',
      parentZoneId: root.id,
      palletCapacity: 30,
    })
    expect(childRes.status).toBe(201)
    const child = (await childRes.json()).data
    createdZoneIds.push(child.id)

    const selfCycle = await req('PATCH', `/storage-zones/update/${root.id}`, session.cookie, { parentZoneId: root.id })
    expect(selfCycle.status).toBe(409)
    expect((await selfCycle.json()).error).toBe('ZONE_HIERARCHY_CYCLE')

    const ancestorCycle = await req('PATCH', `/storage-zones/update/${root.id}`, session.cookie, { parentZoneId: child.id })
    expect(ancestorCycle.status).toBe(409)
    expect((await ancestorCycle.json()).error).toBe('ZONE_HIERARCHY_CYCLE')

    const deleteWithChild = await req('DELETE', `/storage-zones/delete/${root.id}`, session.cookie)
    expect(deleteWithChild.status).toBe(409)
    expect((await deleteWithChild.json()).error).toBe('ZONE_HAS_ACTIVE_CHILDREN')

    const detailRes = await req('GET', `/storage-zones/detail/${root.id}`, session.cookie)
    expect(detailRes.status).toBe(200)
    expect((await detailRes.json()).data.rolledUpPalletCapacity).toBe(80)

    const deleteLeaf = await req('DELETE', `/storage-zones/delete/${child.id}`, session.cookie)
    expect(deleteLeaf.status).toBe(200)
  })

  it('parses valid JSON spec, rejects invalid JSON, preserves specSummary on edit, and guards unit retirement', async () => {
    const session = await createSystemSession([
      'read-storage-zones',
      'write-storage-zones',
      'read-refrigeration-units',
      'write-refrigeration-units',
      'write-maintenance-tickets',
    ])

    const zoneRes = await req('POST', '/storage-zones/create', session.cookie, {
      code: `ZU-${id('z').slice(0, 6)}`,
      name: 'Unit Zone',
      palletCapacity: 20,
    })
    const zone = (await zoneRes.json()).data
    createdZoneIds.push(zone.id)

    const badJson = await req('POST', '/refrigeration-units/create', session.cookie, {
      code: `U-${id('1').slice(0, 6)}`,
      modelName: 'Bad Spec',
      storageZoneId: zone.id,
      nextCalibrationDueDate: '2026-10-01',
      sensorTags: ['p1'],
      specFileContent: '{invalid',
    })
    expect(badJson.status).toBe(422)

    const createRes = await req('POST', '/refrigeration-units/create', session.cookie, {
      code: `U-${id('2').slice(0, 6)}`,
      modelName: 'CryoMax 500',
      storageZoneId: zone.id,
      nextCalibrationDueDate: '2026-10-01',
      sensorTags: ['probe-a', 'probe-a', 'door-b'],
      specFileContent: JSON.stringify({ manufacturer: 'ThermoKing', refrigerant: 'R-449A', capacityKw: 22 }),
    })
    expect(createRes.status).toBe(201)
    const unit = (await createRes.json()).data
    createdUnitIds.push(unit.id)
    expect(unit.sensorTags).toEqual(['probe-a', 'door-b'])
    expect(unit.specSummary).toContain('Manufacturer: ThermoKing')

    const editRes = await req('PATCH', `/refrigeration-units/update/${unit.id}`, session.cookie, {
      modelName: 'CryoMax 500 Updated',
    })
    expect(editRes.status).toBe(200)
    expect((await editRes.json()).data.specSummary).toBe(unit.specSummary)

    const ticketRes = await req('POST', '/maintenance-tickets/create', session.cookie, {
      ticketNumber: `MT-T-${id('t').slice(0, 6)}`,
      unitId: unit.id,
      title: 'Compressor check',
      status: 'open',
      lines: [
        { description: 'Valve', quantity: 2, unitPriceCents: 1500 },
        { description: 'Labor', quantity: 1, unitPriceCents: 8000 },
      ],
    })
    expect(ticketRes.status).toBe(201)
    const ticket = (await ticketRes.json()).data
    createdTicketIds.push(ticket.id)
    expect(ticket.totalCostCents).toBe(11000)

    const unitAfterOpen = await req('GET', `/refrigeration-units/detail/${unit.id}`, session.cookie)
    expect((await unitAfterOpen.json()).data.status).toBe('in_service')

    const retireBlocked = await req('POST', `/refrigeration-units/${unit.id}/status`, session.cookie, { status: 'retired' })
    expect(retireBlocked.status).toBe(409)
    expect((await retireBlocked.json()).error).toBe('UNIT_HAS_OPEN_TICKETS')

    const completeRes = await req('POST', `/maintenance-tickets/${ticket.id}/status`, session.cookie, { status: 'completed' })
    expect(completeRes.status).toBe(200)
    expect((await completeRes.json()).data.closedAt).toBeTruthy()

    const unitAfterComplete = await req('GET', `/refrigeration-units/detail/${unit.id}`, session.cookie)
    expect((await unitAfterComplete.json()).data.status).toBe('online')

    const lockedEdit = await req('PATCH', `/maintenance-tickets/update/${ticket.id}`, session.cookie, { title: 'Nope' })
    expect(lockedEdit.status).toBe(409)
    expect((await lockedEdit.json()).error).toBe('TICKET_LOCKED')
  })

  it('exports formula-safe CSV for maintenance tickets', async () => {
    const session = await createSystemSession([
      'write-storage-zones',
      'write-refrigeration-units',
      'write-maintenance-tickets',
      'export-maintenance-tickets',
    ])

    const zone = (await (await req('POST', '/storage-zones/create', session.cookie, {
      code: `ZC-${id('c').slice(0, 6)}`,
      name: 'CSV Zone',
      palletCapacity: 10,
    })).json()).data
    createdZoneIds.push(zone.id)

    const unit = (await (await req('POST', '/refrigeration-units/create', session.cookie, {
      code: `UC-${id('c').slice(0, 6)}`,
      modelName: 'CSV Unit',
      storageZoneId: zone.id,
      nextCalibrationDueDate: '2026-11-01',
      sensorTags: [],
    })).json()).data
    createdUnitIds.push(unit.id)

    const ticketNum = `MT-CSV-${id('x').slice(0, 5)}`.toUpperCase()
    const ticket = (await (await req('POST', '/maintenance-tickets/create', session.cookie, {
      ticketNumber: ticketNum,
      unitId: unit.id,
      title: '=SUM(A1:A2)',
      status: 'draft',
      lines: [],
    })).json()).data
    createdTicketIds.push(ticket.id)

    const csvRes = await req('GET', `/maintenance-tickets/export?search=${encodeURIComponent(ticketNum)}`, session.cookie)
    expect(csvRes.status).toBe(200)
    expect(csvRes.headers.get('content-disposition')).toContain('maintenance-tickets.csv')
    const csvText = await csvRes.text()
    expect(csvText).toContain(`'${'=SUM(A1:A2)'}`)
  })

  it('enforces gap-free concurrent temperature reading sequences and voiding summary counts', async () => {
    const session = await createSystemSession([
      'write-storage-zones',
      'write-refrigeration-units',
      'read-temperature-readings',
      'write-temperature-readings',
    ])

    const zone = (await (await req('POST', '/storage-zones/create', session.cookie, {
      code: `ZT-${id('t').slice(0, 6)}`,
      name: 'Temp Zone',
      palletCapacity: 10,
    })).json()).data
    createdZoneIds.push(zone.id)

    const unit = (await (await req('POST', '/refrigeration-units/create', session.cookie, {
      code: `UT-${id('t').slice(0, 6)}`,
      modelName: 'Temp Unit',
      storageZoneId: zone.id,
      nextCalibrationDueDate: '2026-11-01',
      sensorTags: [],
    })).json()).data
    createdUnitIds.push(unit.id)

    const [r1, r2] = await Promise.all([
      req('POST', '/temperature-readings/create', session.cookie, { unitId: unit.id, temperatureC: -20.5 }),
      req('POST', '/temperature-readings/create', session.cookie, { unitId: unit.id, temperatureC: 12.25 }),
    ])
    expect(r1.status).toBe(201)
    expect(r2.status).toBe(201)
    const d1 = (await r1.json()).data
    const d2 = (await r2.json()).data
    expect([d1.sequenceNumber, d2.sequenceNumber].sort((a, b) => a - b)).toEqual([1, 2])
    const excursionReading = d1.isExcursion ? d1 : d2
    expect(excursionReading.isExcursion).toBe(true)

    const beforeVoid = await (await req('GET', `/temperature-readings/list?unitId=${unit.id}`, session.cookie)).json()
    expect(beforeVoid.context).toEqual({ activeReadingCount: 2, activeExcursionCount: 1, voidedReadingCount: 0 })

    const voidRes = await req('POST', `/temperature-readings/${excursionReading.id}/void`, session.cookie, { reason: 'Sensor unplugged' })
    expect(voidRes.status).toBe(200)

    const afterVoid = await (await req('GET', `/temperature-readings/list?unitId=${unit.id}`, session.cookie)).json()
    expect(afterVoid.context).toEqual({ activeReadingCount: 1, activeExcursionCount: 0, voidedReadingCount: 1 })

    const secondVoid = await req('POST', `/temperature-readings/${excursionReading.id}/void`, session.cookie, { reason: 'Again' })
    expect(secondVoid.status).toBe(409)
    expect((await secondVoid.json()).error).toBe('READING_ALREADY_VOIDED')
  })

  it('handles public excursion alarm submission and triage conversion without write-maintenance-tickets', async () => {
    const setup = await createSystemSession(['write-storage-zones', 'write-refrigeration-units'])
    const triager = await createSystemSession(['read-excursion-alarms', 'triage-excursion-alarms'])

    const zone = (await (await req('POST', '/storage-zones/create', setup.cookie, {
      code: `ZA-${id('a').slice(0, 6)}`,
      name: 'Alarm Zone',
      palletCapacity: 10,
    })).json()).data
    createdZoneIds.push(zone.id)

    const unit = (await (await req('POST', '/refrigeration-units/create', setup.cookie, {
      code: `UA-${id('a').slice(0, 6)}`,
      modelName: 'Alarm Unit',
      storageZoneId: zone.id,
      nextCalibrationDueDate: '2026-11-01',
      sensorTags: [],
    })).json()).data
    createdUnitIds.push(unit.id)

    const missingCritical = await req('POST', '/public/excursion-alarms', undefined, {
      reporterName: 'Floor Worker',
      reporterEmail: 'worker@example.com',
      unitCode: unit.code,
      severity: 'critical',
      summary: 'High temp',
    })
    expect(missingCritical.status).toBe(400)

    const submitted = await req('POST', '/public/excursion-alarms', undefined, {
      reporterName: 'Floor Worker',
      reporterEmail: 'worker@example.com',
      reporterPhone: '+1-555-0100',
      unitCode: unit.code,
      bayLocation: 'Bay 9',
      severity: 'critical',
      summary: 'High temp observed',
    })
    expect(submitted.status).toBe(201)
    const receipt = (await submitted.json()).data
    expect(receipt.referenceCode).toMatch(/^ALM-[A-Z2-9]{6}$/)

    const [alarmRow] = await getDb()
      .select({ id: excursionAlarms.id })
      .from(excursionAlarms)
      .where(eq(excursionAlarms.referenceCode, receipt.referenceCode))
      .limit(1)
    createdAlarmIds.push(alarmRow.id)

    const convertRes = await req('POST', `/excursion-alarms/${alarmRow.id}/convert`, triager.cookie, {})
    expect(convertRes.status).toBe(201)
    const converted = (await convertRes.json()).data
    createdTicketIds.push(converted.ticket.id)
    expect(converted.alarm.status).toBe('converted')
    expect(converted.ticket.status).toBe('draft')

    const repeatTriage = await req('POST', `/excursion-alarms/${alarmRow.id}/dismiss`, triager.cookie, {})
    expect(repeatTriage.status).toBe(409)
    expect((await repeatTriage.json()).error).toBe('ALARM_ALREADY_TRIAGED')
  })

  it('prevents overlapping inspections and allows back-to-back UTC windows', async () => {
    const session = await createSystemSession([
      'write-storage-zones',
      'write-refrigeration-units',
      'read-inspections',
      'write-inspections',
    ])

    const zone = (await (await req('POST', '/storage-zones/create', session.cookie, {
      code: `ZI-${id('i').slice(0, 6)}`,
      name: 'Insp Zone',
      palletCapacity: 10,
    })).json()).data
    createdZoneIds.push(zone.id)

    const unit = (await (await req('POST', '/refrigeration-units/create', session.cookie, {
      code: `UI-${id('i').slice(0, 6)}`,
      modelName: 'Insp Unit',
      storageZoneId: zone.id,
      nextCalibrationDueDate: '2026-11-01',
      sensorTags: [],
    })).json()).data
    createdUnitIds.push(unit.id)

    const firstRes = await req('POST', '/inspections/create', session.cookie, {
      unitId: unit.id,
      inspectorUserId: session.userId,
      startsAt: '2026-06-01T09:00:00Z',
      endsAt: '2026-06-01T10:00:00Z',
      checklistNotes: 'Morning check',
    })
    expect(firstRes.status).toBe(201)
    const first = (await firstRes.json()).data
    createdInspectionIds.push(first.id)

    const overlapRes = await req('POST', '/inspections/create', session.cookie, {
      unitId: unit.id,
      inspectorUserId: session.userId,
      startsAt: '2026-06-01T09:30:00Z',
      endsAt: '2026-06-01T10:30:00Z',
    })
    expect(overlapRes.status).toBe(409)
    expect((await overlapRes.json()).error).toBe('UNIT_SCHEDULE_CONFLICT')

    const backToBackRes = await req('POST', '/inspections/create', session.cookie, {
      unitId: unit.id,
      inspectorUserId: session.userId,
      startsAt: '2026-06-01T10:00:00Z',
      endsAt: '2026-06-01T11:00:00Z',
    })
    expect(backToBackRes.status).toBe(201)
    createdInspectionIds.push((await backToBackRes.json()).data.id)

    const closeRes = await req('POST', `/inspections/${first.id}/status`, session.cookie, { status: 'completed' })
    expect(closeRes.status).toBe(200)

    const editClosed = await req('PATCH', `/inspections/update/${first.id}`, session.cookie, { checklistNotes: 'Late edit' })
    expect(editClosed.status).toBe(409)
    expect((await editClosed.json()).error).toBe('INSPECTION_LOCKED')
  })
})
