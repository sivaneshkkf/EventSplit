import ExcelJS from 'exceljs'

/**
 * The Excel report (spec §10.6): one sheet per section. Amounts are real
 * numbers (not text) with two decimals, so they can be summed and sorted;
 * the currency is in the column header. rows: reportRows(...). Returns a Blob.
 */

const MONEY = '#,##0.00'
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

function sheet(workbook, name, columns, data) {
  const ws = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 18 }))
  ws.getRow(1).font = { bold: true }
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }
  for (const row of data) ws.addRow(Object.fromEntries(columns.map((c) => [c.key, c.value(row)])))
  columns.forEach((c, i) => {
    if (c.money) ws.getColumn(i + 1).numFmt = MONEY
  })
  return ws
}

const amount = (paise) => paise / 100

export async function buildReportWorkbook(rows, currency) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'EventSplit'
  workbook.created = new Date()
  const cur = `(${currency})`

  const summary = workbook.addWorksheet('Summary')
  summary.columns = [{ width: 34 }, { width: 22 }]
  summary.addRow([rows.title]).font = { bold: true, size: 14 }
  for (const [key, value] of rows.details) summary.addRow([key, value])
  summary.addRow([])
  summary.addRow(['Item', `Value ${cur}`]).font = { bold: true }
  for (const [key, value, kind] of rows.summary) {
    const row = summary.addRow([key, kind === 'money' ? amount(value) : value])
    if (kind === 'money') row.getCell(2).numFmt = MONEY
  }

  sheet(
    workbook,
    'Participants',
    [
      { header: 'Name', key: 'name', width: 28, value: (r) => r.name },
      { header: 'Role', key: 'role', value: (r) => r.role },
      { header: 'Status', key: 'status', value: (r) => r.status },
    ],
    rows.participants,
  )

  sheet(
    workbook,
    'Categories',
    [
      { header: 'Category', key: 'name', width: 28, value: (r) => r.name },
      { header: 'Expenses', key: 'count', width: 12, value: (r) => r.count },
      { header: 'Share (%)', key: 'percent', width: 12, value: (r) => r.percent },
      { header: `Amount ${cur}`, key: 'amount', money: true, value: (r) => amount(r.amountPaise) },
    ],
    rows.categories,
  )

  sheet(
    workbook,
    'Members',
    [
      { header: 'Person', key: 'name', width: 28, value: (r) => r.name },
      { header: `Paid ${cur}`, key: 'paid', money: true, value: (r) => amount(r.paidPaise) },
      { header: `Share ${cur}`, key: 'share', money: true, value: (r) => amount(r.sharePaise) },
      { header: `Paid back ${cur}`, key: 'sent', money: true, value: (r) => amount(r.sentPaise) },
      { header: `Received ${cur}`, key: 'received', money: true, value: (r) => amount(r.receivedPaise) },
      { header: `Balance ${cur}`, key: 'net', money: true, value: (r) => amount(r.netPaise) },
      { header: 'Meaning', key: 'word', width: 12, value: (r) => r.word },
    ],
    rows.members,
  )

  sheet(
    workbook,
    'Expenses',
    [
      { header: 'Date', key: 'date', width: 14, value: (r) => r.date },
      { header: 'Title', key: 'title', width: 30, value: (r) => r.title },
      { header: 'Category', key: 'category', width: 20, value: (r) => r.category },
      { header: 'Paid by', key: 'paidBy', width: 24, value: (r) => r.paidBy },
      { header: `Amount ${cur}`, key: 'amount', money: true, value: (r) => amount(r.amountPaise) },
      { header: 'Status', key: 'status', width: 12, value: (r) => r.status },
    ],
    rows.expenses,
  )

  sheet(
    workbook,
    'Settlements',
    [
      { header: 'Date', key: 'date', width: 14, value: (r) => r.date },
      { header: 'From', key: 'from', width: 22, value: (r) => r.from },
      { header: 'To', key: 'to', width: 22, value: (r) => r.to },
      { header: 'Method', key: 'method', width: 14, value: (r) => r.method },
      { header: 'Reference', key: 'reference', width: 20, value: (r) => r.reference },
      { header: `Amount ${cur}`, key: 'amount', money: true, value: (r) => amount(r.amountPaise) },
      { header: 'Status', key: 'status', width: 12, value: (r) => r.status },
    ],
    rows.settlements,
  )

  if (rows.collection) {
    sheet(
      workbook,
      'Initial collection',
      [
        { header: 'Participant', key: 'name', width: 28, value: (r) => r.name },
        { header: `Expected ${cur}`, key: 'expected', money: true, value: (r) => amount(r.expectedPaise) },
        { header: `Received ${cur}`, key: 'received', money: true, value: (r) => amount(r.receivedPaise) },
        { header: `Pending ${cur}`, key: 'pending', money: true, value: (r) => amount(r.pendingPaise) },
        { header: 'Status', key: 'status', width: 14, value: (r) => r.status },
        { header: 'Payments', key: 'payments', width: 10, value: (r) => r.payments },
        { header: 'Last payment', key: 'last', width: 14, value: (r) => r.lastPayment },
      ],
      rows.collection,
    )
    sheet(
      workbook,
      'Event fund',
      [
        { header: 'Item', key: 'item', width: 30, value: (r) => r.item },
        { header: `Amount ${cur}`, key: 'amount', money: true, value: (r) => amount(r.paise) },
      ],
      rows.fund,
    )
    sheet(
      workbook,
      'Fund ledger',
      [
        { header: 'Date', key: 'date', width: 14, value: (r) => r.date },
        { header: 'Transaction', key: 'type', width: 20, value: (r) => r.type },
        { header: 'Description', key: 'description', width: 36, value: (r) => r.description },
        { header: `Money in ${cur}`, key: 'in', money: true, value: (r) => (r.inPaise ? amount(r.inPaise) : null) },
        { header: `Money out ${cur}`, key: 'out', money: true, value: (r) => (r.outPaise ? amount(r.outPaise) : null) },
        { header: `Balance ${cur}`, key: 'balance', money: true, value: (r) => amount(r.balancePaise) },
      ],
      rows.ledger,
    )
    sheet(
      workbook,
      'Participant statements',
      [
        { header: 'Participant', key: 'name', width: 28, value: (r) => r.name },
        { header: `Expected ${cur}`, key: 'expected', money: true, value: (r) => amount(r.expectedPaise) },
        { header: `Contributed ${cur}`, key: 'contributed', money: true, value: (r) => amount(r.contributedPaise) },
        { header: `Refunded ${cur}`, key: 'returned', money: true, value: (r) => amount(r.returnedPaise) },
        { header: `Paid personally ${cur}`, key: 'personal', money: true, value: (r) => amount(r.personalPaise) },
        { header: `Share ${cur}`, key: 'share', money: true, value: (r) => amount(r.sharePaise) },
        { header: `Balance ${cur}`, key: 'net', money: true, value: (r) => amount(r.netPaise) },
      ],
      rows.statements,
    )
  }

  const buffer = await workbook.xlsx.writeBuffer()
  return new Blob([buffer], { type: XLSX_TYPE })
}
