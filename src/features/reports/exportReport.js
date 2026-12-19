import { downloadBlob } from '@/utils/files'
import { fileSlug } from './reportRules'
import { reportRows } from './reportRows'

/**
 * Builds and downloads the report. jsPDF and ExcelJS are loaded only when
 * someone exports, so they stay out of the main bundle.
 * kind: 'pdf' | 'excel'; ctx: { event, roster, nameOf }
 */
export async function exportReport(kind, report, ctx) {
  const rows = reportRows(report, ctx)
  const date = new Date().toISOString().slice(0, 10)
  const base = `${fileSlug(ctx.event.name)}-report-${date}`
  if (kind === 'pdf') {
    const { buildReportPdf } = await import('./exportPdf')
    downloadBlob(buildReportPdf(rows, ctx.event.currency), `${base}.pdf`)
  } else {
    const { buildReportWorkbook } = await import('./exportExcel')
    downloadBlob(await buildReportWorkbook(rows, ctx.event.currency), `${base}.xlsx`)
  }
}
