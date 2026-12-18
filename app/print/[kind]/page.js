'use client';
import { useEffect, useRef, useState, use } from 'react';
import { dmy, inr } from '@/lib/shared/format';
import { invoiceTotals } from '@/lib/shared/invoice';
import './print.css';

function Barcode({ value }) {
  const ref = useRef();
  useEffect(() => {
    import('jsbarcode').then(({ default: JsBarcode }) => {
      try { JsBarcode(ref.current, String(value || ' '), { format: 'CODE128', displayValue: false, height: 28, width: 1.1, margin: 0 }); } catch {}
    });
  }, [value]);
  return <svg ref={ref} />;
}

function Head({ c }) {
  return (
    <div className="pv-head">
      <div className="pv-co">{c.name || 'NEHAL TOOLS'}</div>
      <div className="pv-addr">{c.address}</div>
    </div>
  );
}

function PlatingPO({ o, company: c }) {
  const total = (o.items || []).reduce((a, i) => a + Number(i.qty || 0), 0);
  return (
    <div className="pv-page po">
      <Head c={c} />
      <div className="pv-row3"><span>Debit Memo</span><b>PURCHASE ORDER</b><span>Original</span></div>
      <div className="pv-line"><b>Order No. :</b> {o.poNo} <span style={{ marginLeft: 'auto' }}><b>Date :</b> {dmy(o.date)}</span></div>
      <div className="pv-line"><b>M/s.:</b> <b style={{ marginLeft: 6 }}>{o.vendor}</b></div>
      <div className="pv-line" style={{ paddingLeft: 40 }}>{o.vendorCity}</div>
      <div className="pv-line"><b>Order By</b> : {o.orderBy} <span style={{ marginLeft: 'auto' }}><b>Order Approval</b> : {o.approval}</span></div>
      <table className="pv-tbl"><thead><tr><th style={{ width: 30 }}>Sr.</th><th>Product Name</th><th>Qty</th><th>Conv.</th><th>KGS</th><th>Unit</th></tr></thead>
        <tbody>{(o.items || []).map((i, k) => <tr key={k}><td>{k + 1}</td><td>{i.product}{i.material ? <div className="pv-sub">{i.material}</div> : null}</td><td className="r">{inr(i.qty, 2)}</td><td /><td /><td>{i.unit || 'KGS'}</td></tr>)}
          <tr className="fill"><td /><td /><td /><td /><td /><td /></tr></tbody>
        <tfoot><tr><td /><td className="r"><b>TOTAL</b></td><td className="r"><b>{inr(total, 2)}</b></td><td /><td /><td /></tr></tfoot></table>
      <div className="pv-line"><b>GSTIN No. :</b> {c.gstin}</div>
      <div className="pv-line" style={{ borderTop: '1px solid #000' }}>Any Rejection Due to Quality Paid by</div>
    </div>
  );
}

function Labels({ rows, company: c }) {
  return (
    <div className="lbl-grid">
      {rows.map((r, i) => (
        <div className="lbl" key={i}>
          <div className="lbl-party">{r.party}</div>
          <div className="lbl-it"><span>IT.NO : {r.itNo}</span><span>{r.note}</span></div>
          <div className="lbl-item">{r.item}</div>
          <div className="lbl-f">QTY : {r.qty}</div>
          <div className="lbl-f">Per Pcs Weight : {r.perPcsWeight}</div>
          <div className="lbl-f">Weight : {r.weight}</div>
          <div className="lbl-m">M. : {String(c.phone || '').replace(/\s/g, '')}</div>
        </div>
      ))}
    </div>
  );
}

function Stickers({ rows, company: c }) {
  return (
    <div className="stk-grid">
      {rows.map((r, i) => (
        <div className="stk" key={i}>
          <Barcode value={`${r.billNo}/${r.itNo}`} />
          <div className="stk-party">{r.party}</div>
          <div>Bill No. : {r.billNo}</div>
          <div>P O No. : {r.poNo}</div>
          <div>Date : {dmy(r.date) || r.date}</div>
          <div>IT. No. : {r.itNo} <span className="stk-code">{r.code ? `(${r.code})` : ''}</span></div>
          <div className="stk-item">{r.item}</div>
          <div className="stk-qty">Qty : {r.qty}</div>
          <div className="stk-web">{c.website || 'www.nutbolt.in'}</div>
        </div>
      ))}
    </div>
  );
}

function Invoice({ inv, company: c }) {
  const t = invoiceTotals(inv, (c.gstin || '24').slice(0, 2));
  const party = <><b>{inv.party}</b><div>{inv.address}</div><div>{inv.city}</div><div>Mob : {inv.phone}</div><div>GSTIN : {inv.gstin}   Place of Supply : {inv.gstin ? inv.gstin.slice(0, 2) : '24'}-Gujarat</div></>;
  return (
    <div className="pv-page inv">
      <div className="pv-head"><div className="pv-co">{c.name || 'NEHAL TOOLS'}</div><div className="pv-addr">OFFICE: {c.address}</div><div className="pv-addr">{c.officeTime}</div><div className="pv-addr">{c.website} / M.{c.phone}  {c.msme ? `· MSME/UDYAM-${c.msme}` : ''}</div></div>
      <div className="pv-row3"><span /><b>TAX INVOICE</b><span>Original</span></div>
      <div className="inv-2"><div><b>Invoice No :</b> {inv.invoiceNo}<br /><b>Date :</b> {dmy(inv.date)}</div><div><b>P O No :</b> {inv.poNo}<br /><b>Date :</b> {dmy(inv.poDate)}  <b>Payment :</b> {inv.paymentDays} Days</div></div>
      <div className="inv-2 bordered"><div><div className="pv-sub">Billed To</div>{party}</div><div><div className="pv-sub">Shipped To</div>{party}</div></div>
      <table className="pv-tbl"><thead><tr><th>Sr</th><th>Product Name</th><th>HSN</th><th>GST %</th><th>Quantity</th><th>Rate</th><th>Disc%</th><th>Amount</th></tr></thead>
        <tbody>{t.items.map((i, k) => <tr key={k}><td>{k + 1}</td><td>{i.item} {i.description}</td><td>{i.hsn}</td><td className="r">{Number(i.gst ?? 18).toFixed(2)}</td><td className="r">{Number(i.qty).toFixed(3)} {i.unit}</td><td className="r">{Number(i.rate).toFixed(4)}</td><td className="r">{Number(i.disc) ? Number(i.disc).toFixed(2) : ''}</td><td className="r">{inr(i.amount)}</td></tr>)}
          <tr className="fill"><td /><td /><td /><td /><td /><td /><td /><td /></tr></tbody>
        <tfoot><tr><td /><td /><td /><td /><td className="r">{t.qty.toFixed(3)}</td><td colSpan={2} className="r">Sub Total</td><td className="r">{inr(t.sub)}</td></tr></tfoot></table>
      <div className="inv-2">
        <div className="small"><div>Packed By : {inv.packedBy}</div><div>Prepared By : {inv.preparedBy}</div><div>Rs. (in words) : <b>{t.words}</b></div><div>MSME/UDYAM NO. : {c.msme}</div><div>GSTIN : {c.gstin} · PAN NO. {c.pan}</div><div>Bank : {c.bankName} · {c.bankBranch} · A/c {c.bankAccount} · IFSC {c.bankIfsc}</div></div>
        <table className="pv-sum"><tbody>
          {t.inter ? <tr><td>IGST</td><td className="r">{inr(t.igst)}</td></tr> : <><tr><td>CGST</td><td className="r">{inr(t.cgst)}</td></tr><tr><td>SGST</td><td className="r">{inr(t.sgst)}</td></tr></>}
          <tr><td>Round Off</td><td className="r">{inr(t.roundOff)}</td></tr><tr><td><b>Bill Amount</b></td><td className="r"><b>{inr(t.total)}</b></td></tr></tbody></table>
      </div>
      <div className="pv-terms">“As per MSME Act, payment is to be within 45 days.” · Goods once sold will not be taken back. · Claims for damage / shortage only within 7 days from receipt of goods.<div style={{ textAlign: 'right', marginTop: 24 }}><b>For, {c.name}</b></div></div>
    </div>
  );
}

function Slip({ s, company: c, month }) {
  const R = (l, v, b) => <tr><td>{l}</td><td className="r">{b ? <b>{v}</b> : v}</td></tr>;
  return (
    <div className="pv-page slip">
      <div className="slip-h">{c.name || 'NEHAL TOOLS'}</div>
      <div className="slip-sub">SALARY PAY SLIP</div>
      <div className="slip-m">{month}</div>
      <table className="slip-t"><tbody>
        <tr><td><b>Name:</b> {s.name}</td><td><b>Designation:</b> {s.designation}</td><td><b>Dept:</b> {s.department}</td><td><b>Emp ID:</b> {s.empId}</td></tr>
      </tbody></table>
      <div className="slip-cols">
        <table className="slip-t"><tbody>
          {R('Basic Payment', '₹ ' + inr(s.monthly), true)}
          {R('Total per day salary', '₹ ' + inr(s.dailyWage))}
          {R('Earned (paid days × per day)', '₹ ' + inr(s.grossWages))}
          {R('Per hour salary', '₹ ' + inr(s.hourly))}
          {R('Over time hours', inr(s.otHours))}
          {R('Over time amount', '₹ ' + inr(s.overtime))}
          {R('Late hours', inr(s.lateHours))}
          {R('Late hours amount (penalty)', '₹ ' + inr(s.penalties))}
          {R('Sub total', '₹ ' + inr(s.grossEarnings), true)}
          <tr className="sec"><td colSpan={2}>SECURE FUND</td></tr>
          {R('Opening secure fund', '₹ ' + inr(s.sfOpening))}
          {R('Secure fund this month', '₹ ' + inr(s.secureFund))}
          {R('Closing secure fund', '₹ ' + inr(Number(s.sfOpening || 0) + Number(s.secureFund || 0)))}
          <tr className="sec"><td colSpan={2}>LOAN</td></tr>
          {R('Total loan / advance', '₹ ' + inr(s.loanTotal))}
          {R('Loan cut this month', '₹ ' + inr(s.loanCut))}
          {R('Final pending loan', '₹ ' + inr(s.loanPendingAfter))}
          <tr className="sec"><td colSpan={2}>ADVANCE SALARY</td></tr>
          {R('Advance salary', '₹ ' + inr(s.advanceCut))}
        </tbody></table>
        <table className="slip-t"><tbody>
          {R('Total days of the month', s.monthDays)}
          {R('Full days', s.fullDays)}
          {R('Half days', s.halfDays)}
          {R('Weekly off / holidays', s.offDays)}
          {R('Paid leave', s.paidLeave)}
          {R('Leave / absent days', s.unpaidDays)}
          {R('T. Salary days', s.paidDays, true)}
          <tr className="sec"><td colSpan={2}>LEAVE DETAIL {s.leaveYear || ''}</td></tr>
          {R('Total leave allowed (year)', s.leaveQuota)}
          {R('Leave used (year)', s.leaveUsed)}
          {R('Final pending leave', s.leaveBalance)}
          <tr className="sec"><td colSpan={2}>OTHER BENEFITS</td></tr>
          {R('Reward / incentive', '₹ ' + inr(s.reward))}
          {R('Other', '₹ ' + inr(s.otherPlus))}
          <tr><td colSpan={2} className="slip-msg">“JAI AMBE” · YES TEAM, THANK YOU · BEST OF LUCK</td></tr>
        </tbody></table>
      </div>
      <div className="slip-net"><span>NET TAKE HOME</span><b>₹ {inr(s.toPay)}</b></div>
      <div className="slip-sign"><span>Authorised by HR Head</span><span>Receiver signature</span></div>
    </div>
  );
}

export default function PrintPage({ params, searchParams }) {
  const { kind } = use(params);
  const { id } = use(searchParams);
  const [data, setData] = useState(null);
  useEffect(() => {
    try { setData(JSON.parse(localStorage.getItem('print:' + id))); } catch { setData(false); }
  }, [id]);
  useEffect(() => { if (data) setTimeout(() => window.print(), 600); }, [data]);
  if (data === null) return null;
  if (!data) return <p style={{ padding: 30 }}>Nothing to print. Open this from the dashboard again.</p>;
  const c = data.company || {};
  return (
    <div className={'pv pv-' + kind}>
      <div className="no-print pv-bar"><button onClick={() => window.print()}>Print / Save as PDF</button><button onClick={() => window.close()}>Close</button></div>
      {kind === 'plating-po' && <PlatingPO o={data.o} company={c} />}
      {kind === 'labels' && <Labels rows={data.rows} company={c} />}
      {kind === 'stickers' && <Stickers rows={data.rows} company={c} />}
      {kind === 'invoice' && <Invoice inv={data.inv} company={c} />}
      {kind === 'salary-slip' && data.slips.map((s, i) => <Slip key={i} s={s} company={c} month={data.month} />)}
    </div>
  );
}
