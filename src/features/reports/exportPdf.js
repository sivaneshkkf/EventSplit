import { jsPDF } from 'jspdf'
import { formatMoneyCode } from '@/utils/money'

/**
 * The PDF report (spec §10.6): event, participants, totals, categories,
 * member-wise breakdown, expense and settlement history, final balances.
 * A4 portrait, drawn with jsPDF's built-in Helvetica, so amounts use the
 * currency code ("INR 1,200.00"): the standard fonts have no ₹ sign.
 * rows: reportRows(...). Returns a Blob.
 */

const PAGE = { width: 595.28, height: 841.89, margin: 40 }
const INK = [30, 41, 59]
const MUTED = [100, 116, 139]
const LINE = [226, 232, 240]
const BRAND = [79, 70, 229]

export function buildReportPdf(rows, currency) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const money = (paise) => formatMoneyCode(paise, currency)
  const width = PAGE.width - PAGE.margin * 2
  let y = PAGE.margin

  const ensure = (height) => {
    if (y + height > PAGE.height - PAGE.margin) {
      doc.addPage()
      y = PAGE.margin
    }
  }
  const fit = (text, max) => {
    const value = String(text ?? '')
    if (doc.getTextWidth(value) <= max) return value
    let cut = value
    while (cut.length > 1 && doc.getTextWidth(`${cut}…`) > max) cut = cut.slice(0, -1)
    return `${cut}…`
  }
  const heading = (text) => {
    ensure(40)
    y += 12
    doc
      .setFont('helvetica', 'bold')
      .setFontSize(13)
      .setTextColor(...INK)
    doc.text(text, PAGE.margin, y)
    y += 8
    doc
      .setDrawColor(...BRAND)
      .setLineWidth(1)
      .line(PAGE.margin, y, PAGE.margin + 40, y)
    y += 14
  }
  /** columns: [{ header, width (fraction), align, value(row) }] */
  const table = (columns, data, empty = 'Nothing recorded.') => {
    doc.setFontSize(9)
    if (!data.length) {
      ensure(16)
      doc
        .setFont('helvetica', 'normal')
        .setTextColor(...MUTED)
        .text(empty, PAGE.margin, y)
      y += 16
      return
    }
    const xs = []
    let x = PAGE.margin
    for (const c of columns) {
      xs.push(x)
      x += c.width * width
    }
    const drawRow = (cells, bold, color) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal').setTextColor(...color)
      cells.forEach((cell, i) => {
        const c = columns[i]
        const w = c.width * width - (c.align === 'right' ? 15 : 6)
        const text = fit(cell, w)
        if (c.align === 'right') doc.text(text, xs[i] + c.width * width - 12, y, { align: 'right' })
        else doc.text(text, xs[i] + 3, y)
      })
    }
    const header = () => {
      drawRow(
        columns.map((c) => c.header),
        true,
        MUTED,
      )
      y += 6
      doc
        .setDrawColor(...LINE)
        .setLineWidth(0.75)
        .line(PAGE.margin, y, PAGE.margin + width, y)
      y += 12
    }
    ensure(36)
    header()
    for (const row of data) {
      if (y + 14 > PAGE.height - PAGE.margin) {
        doc.addPage()
        y = PAGE.margin
        header()
      }
      drawRow(
        columns.map((c) => c.value(row)),
        false,
        INK,
      )
      y += 15
    }
    y += 4
  }

  // Title
  doc
    .setFont('helvetica', 'bold')
    .setFontSize(20)
    .setTextColor(...INK)
  doc.text(fit(rows.title, width), PAGE.margin, y + 10)
  y += 28
  doc.setFont('helvetica', 'normal').setFontSize(10)
  for (const [key, value] of rows.details) {
    doc.setTextColor(...MUTED).text(`${key}:`, PAGE.margin, y)
    doc.setTextColor(...INK).text(fit(value, width - 70), PAGE.margin + 70, y)
    y += 14
  }

  heading('Summary')
  table(
    [
      { header: 'Item', width: 0.6, value: (r) => r[0] },
      { header: 'Value', width: 0.4, align: 'right', value: (r) => (r[2] === 'money' ? money(r[1]) : String(r[1])) },
    ],
    rows.summary,
  )

  heading('Participants')
  table(
    [
      { header: 'Name', width: 0.5, value: (r) => r.name },
      { header: 'Role', width: 0.25, value: (r) => r.role },
      { header: 'Status', width: 0.25, value: (r) => r.status },
    ],
    rows.participants,
  )

  heading('Spending by category')
  table(
    [
      { header: 'Category', width: 0.4, value: (r) => r.name },
      { header: 'Expenses', width: 0.15, align: 'right', value: (r) => String(r.count) },
      { header: 'Share', width: 0.15, align: 'right', value: (r) => `${r.percent}%` },
      { header: 'Amount', width: 0.3, align: 'right', value: (r) => money(r.amountPaise) },
    ],
    rows.categories,
    'No approved expenses yet.',
  )

  heading('Member-wise breakdown')
  table(
    [
      { header: 'Person', width: 0.28, value: (r) => r.name },
      { header: 'Paid', width: 0.18, align: 'right', value: (r) => money(r.paidPaise) },
      { header: 'Share', width: 0.18, align: 'right', value: (r) => money(r.sharePaise) },
      { header: 'Paid back', width: 0.18, align: 'right', value: (r) => money(r.sentPaise) },
      { header: 'Received', width: 0.18, align: 'right', value: (r) => money(r.receivedPaise) },
    ],
    rows.members,
  )

  heading('Expense history')
  table(
    [
      { header: 'Date', width: 0.14, value: (r) => r.date },
      { header: 'Title', width: 0.25, value: (r) => r.title },
      { header: 'Category', width: 0.16, value: (r) => r.category },
      { header: 'Paid by', width: 0.17, value: (r) => r.paidBy },
      { header: 'Amount', width: 0.17, align: 'right', value: (r) => money(r.amountPaise) },
      { header: 'Status', width: 0.11, value: (r) => r.status },
    ],
    rows.expenses,
    'No expenses yet.',
  )

  heading('Settlement history')
  table(
    [
      { header: 'Date', width: 0.14, value: (r) => r.date },
      { header: 'From', width: 0.17, value: (r) => r.from },
      { header: 'To', width: 0.17, value: (r) => r.to },
      { header: 'Method', width: 0.15, value: (r) => r.method },
      { header: 'Amount', width: 0.22, align: 'right', value: (r) => money(r.amountPaise) },
      { header: 'Status', width: 0.15, value: (r) => r.status },
    ],
    rows.settlements,
    'No payments recorded yet.',
  )

  if (rows.collection) {
    heading('Initial collection')
    table(
      [
        { header: 'Participant', width: 0.28, value: (r) => r.name },
        { header: 'Expected', width: 0.18, align: 'right', value: (r) => money(r.expectedPaise) },
        { header: 'Received', width: 0.18, align: 'right', value: (r) => money(r.receivedPaise) },
        { header: 'Pending', width: 0.18, align: 'right', value: (r) => money(r.pendingPaise) },
        { header: 'Status', width: 0.18, value: (r) => r.status },
      ],
      rows.collection,
      'No participants.',
    )
    heading('Event fund')
    table(
      [
        { header: 'Item', width: 0.6, value: (r) => r.item },
        {
          header: 'Amount',
          width: 0.4,
          align: 'right',
          value: (r) => (r.paise < 0 ? `-${money(-r.paise)}` : money(r.paise)),
        },
      ],
      rows.fund,
    )
    heading('Fund transactions')
    table(
      [
        { header: 'Date', width: 0.13, value: (r) => r.date },
        { header: 'Transaction', width: 0.16, value: (r) => r.type },
        { header: 'Description', width: 0.26, value: (r) => r.description },
        { header: 'In', width: 0.15, align: 'right', value: (r) => (r.inPaise ? money(r.inPaise) : '') },
        { header: 'Out', width: 0.15, align: 'right', value: (r) => (r.outPaise ? money(r.outPaise) : '') },
        { header: 'Balance', width: 0.15, align: 'right', value: (r) => money(r.balancePaise) },
      ],
      rows.ledger,
      'No fund transactions yet.',
    )
    heading('Participant statements')
    table(
      [
        { header: 'Person', width: 0.22, value: (r) => r.name },
        { header: 'Contributed', width: 0.16, align: 'right', value: (r) => money(r.contributedPaise) },
        { header: 'Refunded', width: 0.15, align: 'right', value: (r) => money(r.returnedPaise) },
        { header: 'Paid', width: 0.15, align: 'right', value: (r) => money(r.personalPaise) },
        { header: 'Share', width: 0.15, align: 'right', value: (r) => money(r.sharePaise) },
        {
          header: 'Balance',
          width: 0.17,
          align: 'right',
          value: (r) => (r.netPaise === 0 ? money(0) : `${r.netPaise > 0 ? '+' : '-'}${money(Math.abs(r.netPaise))}`),
        },
      ],
      rows.statements,
    )
  }

  heading('Final balances')
  table(
    [
      { header: 'Person', width: 0.45, value: (r) => r.name },
      { header: '', width: 0.2, value: (r) => r.word },
      {
        header: 'Balance',
        width: 0.35,
        align: 'right',
        value: (r) => (r.netPaise === 0 ? money(0) : `${r.netPaise > 0 ? '+' : '-'}${money(Math.abs(r.netPaise))}`),
      },
    ],
    rows.members,
  )

  // Footer on every page
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    doc
      .setFont('helvetica', 'normal')
      .setFontSize(8)
      .setTextColor(...MUTED)
    doc.text(`EventSplit – ${fit(rows.title, 300)}`, PAGE.margin, PAGE.height - 20)
    doc.text(`Page ${page} of ${pages}`, PAGE.width - PAGE.margin, PAGE.height - 20, { align: 'right' })
  }
  return doc.output('blob')
}
