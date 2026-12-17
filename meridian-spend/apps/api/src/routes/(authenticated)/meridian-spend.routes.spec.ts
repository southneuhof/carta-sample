import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { inArray } from 'drizzle-orm'
import { app } from '../../app'
import { closeDb, getDb } from '../../db'
import { cleanupSessions, createSystemSession, testId as id } from '../../testing/session'
import { departments } from './departments/schema'
import { purchaseRequests } from './purchase-requests/schema'
import { vendorBills } from './vendor-bills/schema'
import { vendors } from './vendors/schema'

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

describe('meridian spend routes', () => {
  const createdBillIds: string[] = []
  const createdRequestIds: string[] = []
  const createdVendorIds: string[] = []
  const createdDepartmentIds: string[] = []

  afterEach(async () => {
    const db = getDb()
    if (createdBillIds.length) {
      await db.delete(vendorBills).where(inArray(vendorBills.id, createdBillIds.splice(0)))
    }
    if (createdRequestIds.length) {
      await db.delete(purchaseRequests).where(inArray(purchaseRequests.id, createdRequestIds.splice(0)))
    }
    if (createdVendorIds.length) {
      await db.delete(vendors).where(inArray(vendors.id, createdVendorIds.splice(0)))
    }
    if (createdDepartmentIds.length) {
      await db.delete(departments).where(inArray(departments.id, createdDepartmentIds.splice(0)))
    }
    await cleanupSessions()
  })

  afterAll(closeDb)

  it('enforces approval threshold (> $5,000), request workflow, budget rollups, and bill conversion', async () => {
    const admin = await createSystemSession([
      'read-departments',
      'write-departments',
      'read-vendors',
      'write-vendors',
      'read-purchase-requests',
      'write-purchase-requests',
    ])
    const manager = await createSystemSession([
      'read-departments',
      'read-purchase-requests',
      'approve-purchase-requests',
    ])
    const controller = await createSystemSession([
      'read-departments',
      'read-purchase-requests',
      'approve-purchase-requests',
      'approve-high-value-requests',
      'read-vendor-bills',
      'write-vendor-bills',
      'post-vendor-bills',
    ])

    const deptRes = await req('POST', '/departments/create', admin.cookie, {
      code: `D${id('d').slice(0, 6)}`,
      name: 'Test Engineering',
      costCenter: 'CC-9001',
      annualBudgetCents: 2_000_000,
    })
    expect(deptRes.status).toBe(201)
    const dept = (await deptRes.json()).data
    createdDepartmentIds.push(dept.id)

    const vendRes = await req('POST', '/vendors/create', admin.cookie, {
      code: `V${id('v').slice(0, 6)}`,
      name: 'Test Supplier',
      category: 'hardware',
      paymentTermsDays: 30,
      contactName: 'Sam Patel',
      contactEmail: 'billing@test-supplier.example',
    })
    expect(vendRes.status).toBe(201)
    const vend = (await vendRes.json()).data
    createdVendorIds.push(vend.id)

    const emptyReqRes = await req('POST', '/purchase-requests/create', admin.cookie, {
      requestNumber: `PR-E-${id('e').slice(0, 5)}`,
      departmentId: dept.id,
      vendorId: vend.id,
      title: 'Empty request',
      neededByDate: '2026-07-15',
      lines: [],
    })
    expect(emptyReqRes.status).toBe(201)
    const emptyReq = (await emptyReqRes.json()).data
    createdRequestIds.push(emptyReq.id)

    const emptySubmit = await req('POST', `/purchase-requests/${emptyReq.id}/submit`, admin.cookie)
    expect(emptySubmit.status).toBe(409)
    expect((await emptySubmit.json()).error).toBe('REQUEST_REQUIRES_LINES')

    const lowReqRes = await req('POST', '/purchase-requests/create', admin.cookie, {
      requestNumber: `PR-L-${id('l').slice(0, 5)}`,
      departmentId: dept.id,
      vendorId: vend.id,
      title: 'Under threshold peripherals',
      neededByDate: '2026-07-20',
      lines: [
        { description: 'Monitor arm', quantity: 4, unitPriceCents: 60_000 },
        { description: 'USB-C dock', quantity: 2, unitPriceCents: 80_000 },
      ],
    })
    expect(lowReqRes.status).toBe(201)
    const lowReq = (await lowReqRes.json()).data
    createdRequestIds.push(lowReq.id)
    expect(lowReq.totalAmountCents).toBe(400_000)

    const submitLow = await req('POST', `/purchase-requests/${lowReq.id}/submit`, admin.cookie)
    expect(submitLow.status).toBe(200)
    expect((await submitLow.json()).data.status).toBe('submitted')

    const approveLow = await req('POST', `/purchase-requests/${lowReq.id}/approve`, manager.cookie, {
      decisionNote: 'Approved by manager',
    })
    expect(approveLow.status).toBe(200)
    expect((await approveLow.json()).data.status).toBe('approved')

    const highReqRes = await req('POST', '/purchase-requests/create', admin.cookie, {
      requestNumber: `PR-H-${id('h').slice(0, 5)}`,
      departmentId: dept.id,
      vendorId: vend.id,
      title: 'High value cluster',
      neededByDate: '2026-08-01',
      lines: [{ description: 'Compute node', quantity: 2, unitPriceCents: 400_000 }],
    })
    expect(highReqRes.status).toBe(201)
    const highReq = (await highReqRes.json()).data
    createdRequestIds.push(highReq.id)
    expect(highReq.totalAmountCents).toBe(800_000)

    const submitHigh = await req('POST', `/purchase-requests/${highReq.id}/submit`, admin.cookie)
    expect(submitHigh.status).toBe(200)

    const managerBlocked = await req('POST', `/purchase-requests/${highReq.id}/approve`, manager.cookie, {})
    expect(managerBlocked.status).toBe(403)

    const deptBeforeBill = await (await req('GET', `/departments/detail/${dept.id}`, controller.cookie)).json()
    expect(deptBeforeBill.data.committedCents).toBe(1_200_000)
    expect(deptBeforeBill.data.spentCents).toBe(0)
    expect(deptBeforeBill.data.remainingBudgetCents).toBe(800_000)

    const controllerApproved = await req('POST', `/purchase-requests/${highReq.id}/approve`, controller.cookie, {
      decisionNote: 'Controller sign-off',
    })
    expect(controllerApproved.status).toBe(200)
    expect((await controllerApproved.json()).data.status).toBe('approved')

    const convertRes = await req('POST', `/purchase-requests/${highReq.id}/convert-bill`, controller.cookie, {
      invoiceDate: '2026-06-01',
      dueDate: '2026-07-01',
    })
    expect(convertRes.status).toBe(201)
    const converted = (await convertRes.json()).data
    createdBillIds.push(converted.bill.id)
    expect(converted.request.status).toBe('billed')
    expect(converted.bill.status).toBe('draft')
    expect(converted.bill.amountCents).toBe(800_000)
    expect(converted.bill.sourceRequestId).toBe(highReq.id)

    const postRes = await req('POST', `/vendor-bills/${converted.bill.id}/post`, controller.cookie)
    expect(postRes.status).toBe(200)
    expect((await postRes.json()).data.status).toBe('posted')

    const deptAfterPost = await (await req('GET', `/departments/detail/${dept.id}`, controller.cookie)).json()
    expect(deptAfterPost.data.committedCents).toBe(400_000)
    expect(deptAfterPost.data.spentCents).toBe(800_000)
    expect(deptAfterPost.data.remainingBudgetCents).toBe(800_000)
  })

  it('rejects edits and deletes on posted/paid bills and exports formula-safe CSV', async () => {
    const controller = await createSystemSession([
      'write-departments',
      'write-vendors',
      'read-vendor-bills',
      'write-vendor-bills',
      'post-vendor-bills',
      'export-vendor-bills',
    ])

    const dept = (await (await req('POST', '/departments/create', controller.cookie, {
      code: `DB${id('b').slice(0, 5)}`,
      name: 'Bill Test Dept',
      costCenter: 'CC-9002',
      annualBudgetCents: 1_000_000,
    })).json()).data
    createdDepartmentIds.push(dept.id)

    const vend = (await (await req('POST', '/vendors/create', controller.cookie, {
      code: `VB${id('b').slice(0, 5)}`,
      name: 'Bill Test Vendor',
      category: 'services',
      paymentTermsDays: 15,
      contactName: 'Alex Kim',
      contactEmail: 'ap@billvendor.example',
    })).json()).data
    createdVendorIds.push(vend.id)

    const billNumber = `BILL-T-${id('x').slice(0, 5)}`.toUpperCase()
    const billRes = await req('POST', '/vendor-bills/create', controller.cookie, {
      billNumber,
      vendorId: vend.id,
      departmentId: dept.id,
      invoiceDate: '2026-05-10',
      dueDate: '2026-05-25',
      amountCents: 250_000,
      notes: '=SUM(A1:A2)',
    })
    expect(billRes.status).toBe(201)
    const bill = (await billRes.json()).data
    createdBillIds.push(bill.id)

    const postRes = await req('POST', `/vendor-bills/${bill.id}/post`, controller.cookie)
    expect(postRes.status).toBe(200)

    const patchPosted = await req('PATCH', `/vendor-bills/update/${bill.id}`, controller.cookie, {
      notes: 'Attempt edit',
    })
    expect(patchPosted.status).toBe(409)
    expect((await patchPosted.json()).error).toBe('BILL_LOCKED')

    const deletePosted = await req('DELETE', `/vendor-bills/delete/${bill.id}`, controller.cookie)
    expect(deletePosted.status).toBe(409)
    expect((await deletePosted.json()).error).toBe('BILL_LOCKED')

    const payRes = await req('POST', `/vendor-bills/${bill.id}/pay`, controller.cookie)
    expect(payRes.status).toBe(200)
    expect((await payRes.json()).data.status).toBe('paid')

    const patchPaid = await req('PATCH', `/vendor-bills/update/${bill.id}`, controller.cookie, {
      amountCents: 100,
    })
    expect(patchPaid.status).toBe(409)

    const csvRes = await req('GET', `/vendor-bills/export?status=paid&search=${encodeURIComponent(billNumber)}`, controller.cookie)
    expect(csvRes.status).toBe(200)
    expect(csvRes.headers.get('content-disposition')).toContain('vendor-bills.csv')
    const csvText = await csvRes.text()
    expect(csvText).toContain(billNumber)
    expect(csvText).toContain(`'${'=SUM(A1:A2)'}`)
  })

  it('supports rejecting a submitted request with a decision note', async () => {
    const setup = await createSystemSession([
      'write-departments',
      'write-vendors',
      'write-purchase-requests',
      'approve-purchase-requests',
      'read-purchase-requests',
    ])

    const dept = (await (await req('POST', '/departments/create', setup.cookie, {
      code: `DR${id('r').slice(0, 5)}`,
      name: 'Reject Dept',
      costCenter: 'CC-9003',
      annualBudgetCents: 500_000,
    })).json()).data
    createdDepartmentIds.push(dept.id)

    const vend = (await (await req('POST', '/vendors/create', setup.cookie, {
      code: `VR${id('r').slice(0, 5)}`,
      name: 'Reject Vendor',
      category: 'logistics',
      paymentTermsDays: 30,
      contactName: 'Pat Lee',
      contactEmail: 'pat@rejectvendor.example',
    })).json()).data
    createdVendorIds.push(vend.id)

    const pr = (await (await req('POST', '/purchase-requests/create', setup.cookie, {
      requestNumber: `PR-R-${id('r').slice(0, 5)}`,
      departmentId: dept.id,
      vendorId: vend.id,
      title: 'Overpriced rush courier',
      neededByDate: '2026-07-01',
      lines: [{ description: 'Charter van', quantity: 1, unitPriceCents: 180_000 }],
    })).json()).data
    createdRequestIds.push(pr.id)

    await req('POST', `/purchase-requests/${pr.id}/submit`, setup.cookie)

    const rejectRes = await req('POST', `/purchase-requests/${pr.id}/reject`, setup.cookie, {
      decisionNote: 'Use standard freight vendor instead.',
    })
    expect(rejectRes.status).toBe(200)
    const rejected = (await rejectRes.json()).data
    expect(rejected.status).toBe('rejected')
    expect(rejected.decisionNote).toBe('Use standard freight vendor instead.')
  })
})
