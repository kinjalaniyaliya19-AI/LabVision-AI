import { useEffect, useState } from 'react'
import './Allsights.css'

const API = `${import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`}/api/ai`
const money = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

function Metric({ label, value, detail }) {
  return <div className="aii-metric"><span>{label}</span><strong>{value ?? '—'}</strong><small>{detail || 'From saved SQLite records'}</small></div>
}

function Panel({ title, subtitle, children }) {
  return <section className="aii-panel"><div className="aii-panel-head"><div><h3>{title}</h3><p>{subtitle}</p></div></div>{children}</section>
}

function Risk({ value }) {
  return <span className={`aii-risk aii-risk-${String(value || 'unknown').toLowerCase()}`}>{value || 'Unknown'}</span>
}

export default function AIInsights() {
  const [data, setData] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const names = ['insights', 'inventory-prediction', 'project-risks', 'design-intelligence', 'quotation-intelligence']
      const responses = await Promise.all(names.map(name => fetch(`${API}/${name}`, { credentials: 'include' })))
      const payloads = await Promise.all(responses.map(async response => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.detail || 'AI insights could not be loaded.')
        return body
      }))
      setData(Object.fromEntries(names.map((name, index) => [name, payloads[index]])))
    } catch (err) {
      setError(err.message || 'Could not connect to the LabVision AI backend.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const summary = data.insights?.summary || {}
  const inventory = data['inventory-prediction']?.items || []
  const risks = data['project-risks']?.projects || []
  const designs = data['design-intelligence'] || {}
  const quotes = data['quotation-intelligence'] || {}

  if (loading) return <div className="aii-page"><div className="aii-loading">Preparing insights from your saved business data...</div></div>

  return (
    <div className="aii-page">
      <div className="aii-title-row">
        <div><span className="aii-eyebrow">LABVISION AI</span><h2>Business Intelligence</h2><p>Live analysis based on records saved in your SQLite database.</p></div>
        <button className="aii-refresh" onClick={load}>↻ Refresh insights</button>
      </div>
      {error && <div className="aii-error">{error}</div>}
      <div className="aii-metrics">
        <Metric label="Total projects" value={summary.total_projects} detail={`${summary.active_projects || 0} currently in progress`} />
        <Metric label="Project value" value={money(summary.project_value)} />
        <Metric label="Low-stock products" value={summary.low_stock_items} detail="At or below reorder level" />
        <Metric label="Customers" value={summary.customers} />
        <Metric label="Quotations" value={summary.quotations} detail={`${summary.approved_quotations || 0} approved`} />
        <Metric label="Design items detected" value={summary.detected_furniture_items} detail={`${summary.saved_design_analyses || 0} saved analyses`} />
      </div>

      <div className="aii-grid">
        <Panel title="AI Inventory Prediction" subtitle="Stock alerts and usage-based run-out estimates where usage data exists.">
          {inventory.length ? <div className="aii-table-wrap"><table><thead><tr><th>Product</th><th>Stock</th><th>Reorder at</th><th>Est. days left</th><th>Risk</th></tr></thead><tbody>
            {inventory.map((item, index) => <tr key={item.id || index}><td>{item.name}</td><td>{item.stock}</td><td>{item.reorder_level}</td><td>{item.estimated_days_remaining ?? 'Usage not recorded'}</td><td><Risk value={item.risk} /></td></tr>)}
          </tbody></table></div> : <p className="aii-empty">No product stock records found yet.</p>}
          <p className="aii-note">{data['inventory-prediction']?.note}</p>
        </Panel>

        <Panel title="AI Project Risk Analysis" subtitle="Checks recorded project status and due dates for delay indicators.">
          {risks.length ? <div className="aii-list">{risks.map((item, index) => <article className="aii-list-row" key={item.id || index}><div><strong>{item.name}</strong><small>{item.client || 'Client not recorded'} · {item.status}</small><p>{item.risk_factors.join(' · ')}</p></div><Risk value={item.risk} /></article>)}</div> : <p className="aii-empty">No project records found yet.</p>}
          <p className="aii-note">Risk uses due date/status only; it does not invent delay probabilities.</p>
        </Panel>

        <Panel title="AI Design Intelligence" subtitle="Previously extracted furniture and specifications from saved PDF analyses.">
          <div className="aii-inline-stats"><strong>{designs.analysis_count || 0}</strong><span>analyses</span><strong>{designs.detected_item_count || 0}</strong><span>furniture items</span></div>
          {designs.analyses?.length ? designs.analyses.map(group => <div className="aii-design-group" key={group.analysis_id}><strong>Analysis · {group.analysis_date}</strong><div className="aii-table-wrap"><table><thead><tr><th>Furniture</th><th>W × H × D</th><th>Qty</th><th>Material</th><th>Confidence</th></tr></thead><tbody>{group.items.map((item, i) => <tr key={i}><td>{item.furniture_name || 'Unnamed'}</td><td>{[item.width, item.height, item.depth].map(v => v ?? '—').join(' × ')}</td><td>{item.quantity ?? '—'} {item.unit || ''}</td><td>{item.material || '—'}</td><td>{item.confidence || '—'}</td></tr>)}</tbody></table></div></div>) : <p className="aii-empty">No saved design-analysis items yet. Analyze a text-based PDF first.</p>}
        </Panel>

        <Panel title="AI Quotation Intelligence" subtitle="Compares recorded quotation totals with saved line-item or catalogue rates where possible.">
          <div className="aii-quote-total"><span>Recorded quotation value</span><strong>{money(quotes.recorded_quotation_value)}</strong></div>
          {quotes.quotations?.length ? <div className="aii-table-wrap"><table><thead><tr><th>Quote</th><th>Customer</th><th>Amount</th><th>Indicative margin</th></tr></thead><tbody>{quotes.quotations.map((q, i) => <tr key={q.id || i}><td>{q.id || '—'}</td><td>{q.customer || '—'}</td><td>{q.amount == null ? '—' : money(q.amount)}</td><td>{q.indicative_margin_percent == null ? 'Insufficient cost data' : `${q.indicative_margin_percent}%`}</td></tr>)}</tbody></table></div> : <p className="aii-empty">No quotation records found yet.</p>}
          <p className="aii-note">{quotes.note}</p>
        </Panel>
      </div>
      <p className="aii-footer">Generated from current database records · {data.insights?.generated_at || ''}</p>
    </div>
  )
}
