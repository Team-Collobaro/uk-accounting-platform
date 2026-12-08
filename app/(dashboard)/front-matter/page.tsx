import React from 'react'
import Link from 'next/link'
import { PARTS, MODULE_TITLES, COURSE_2_PARTS, COURSE_3_PARTS, getModuleCode } from '@/lib/courseData'

export default function FrontMatterPage() {
  return (
    <div id="lesson-screen" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
      
      {/* Top Bar */}
      <div id="lesson-topbar" style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '16px 40px', borderBottom: '1px solid var(--line-soft)',
        background: 'var(--bg-alt)', zIndex: 10, flexShrink: 0
      }}>
        <div className="topbar-breadcrumb" id="topbar-breadcrumb">
          <span style={{ color: '#94a3b8' }}>Course Info &rsaquo; </span>
          <strong>Front Matter</strong>
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        {/* Main Content Area */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflowY: 'auto' }}>
          
          <div id="lesson-body" style={{ flex: 1, padding: '40px 60px 80px', maxWidth: 860, margin: '0 auto', width: '100%' }}>
            
            <section id="welcome">
              <h1 className="book-title">UK Bookkeeping, Accounting<br />&amp; <em>Taxation</em> — Master Course</h1>
              <div className="book-sub">A 150-hour, ACCA/ACA-grade programme covering every UK compliance scenario from
                incorporation through cessation, with full FRS 102/105 disclosure reasoning, end-of-section MCQ assessments,
                and step-by-step software walkthroughs.</div>

              <div className="callout info">
                <span className="label">How to use this course</span>
                <p>This is a single, self-contained reference text. Each <strong>Module</strong> follows the same pattern: (1)
                  <em>Learning objectives</em> &mdash; what you will be able to do after the module; (2) <em>Technical
                    content</em> with worked numerical examples, journal entries, legislation references and FRS citations;
                  (3) <em>Module summary</em>; and (4) <em>Knowledge-check MCQs</em> with click-to-reveal feedback. Work
                  top-to-bottom in order &mdash; later modules assume earlier knowledge.</p>
                <p>The interactive quiz tracker (sidebar) updates as you complete sections. Your progress is stored only in
                  the page memory for the session.</p>
              </div>

              <div className="callout warn">
                <span className="label">Tax-year currency</span>
                <p>All numerical examples use <strong>2024/25</strong> rates as the primary teaching year, with
                  <strong>2025/26</strong> uplifts noted where the change is material. Rates revise annually at the Spring
                  &amp; Autumn statements &mdash; always confirm current rates against <code>gov.uk</code> before applying to
                  a live client.</p>
              </div>

              <div className="callout danger">
                <span className="label">Educational use</span>
                <p>This course is a <strong>technical reference for trainee accountants and bookkeepers</strong>. It does not
                  constitute regulated tax or legal advice for any specific person or business. Anyone advising clients
                  commercially must be appropriately qualified and supervised by a recognised body (ICAEW, ACCA, AAT, CIMA,
                  CIOT, ATT or equivalent), or be HMRC-supervised for AML.</p>
              </div>
            </section>

            <section id="visuals">
              <h2 style={{ marginTop: '48px' }}>Visual mockups are embedded throughout</h2>
              <p>This course interleaves <strong>visual mockups</strong> with the technical content. When a module covers a
                software workflow (Xero, QBO, Dext, BrightPay, TaxCalc), you'll find a faithful HTML mockup of the relevant
                screen alongside the explanation. When Part 5 covers year-end accounts, each balance sheet line has a
                working-paper visual showing how to evidence and tie back the figure.</p>
              <p style={{ marginTop: '12px' }}>Look for the <strong>visual block</strong> marker beside each topic:</p>
              <div className="visual-block" style={{ marginTop: '16px' }}>
                <div className="vb-head">
                  <span className="vb-tag">Visual</span>
                  <h4 className="vb-title">Example — every visual block looks like this</h4>
                </div>
                <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--ink-soft)' }}>Visual blocks pair an explanation with a
                  mockup. Read left-to-right: steps and key checks on the left, the simulated platform screen on the right.
                  The mockups cover what to do AND what the screen looks like when you do it.</p>
              </div>
            </section>

            <hr className="sec thick" />

            <section id="contents">
              <h2 style={{ marginTop: 0 }}>Master Contents</h2>
              <div className="master-toc">
                <h2>The 12 Parts &amp; 87 Modules</h2>
                
                {PARTS.map(part => (
                  <React.Fragment key={part.number}>
                    <h3>Part {part.number} &middot; {part.title}</h3>
                    <ul>
                      {part.modules.map(modId => {
                        const modNumber = parseInt(modId.replace(/\D/g, ''), 10)
                        return (
                          <li key={modId}>
                            <Link href={`/course/${modId}`}>
                              {modNumber}. {MODULE_TITLES[modId]}
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  </React.Fragment>
                ))}

              </div>
            </section>

            <hr className="sec thick" />

            <section id="vcfo-welcome">
              <h1 className="book-title">Course 2 · Virtual CFO<br />&amp; <em>Fractional FD</em></h1>
              <div className="book-sub">An advanced ~55-hour advisory course unlocked after completing Course 1. Built for accountants moving beyond compliance into genuine strategic value for owner-managed UK businesses.</div>

              <div className="callout info">
                <span className="label">Who this course is for</span>
                <p>Graduates of Course 1 and qualified or part-qualified ACA / ACCA / AAT / CIMA accountants servicing UK SME clients. Assumes you can already prepare a set of accounts, file a CT600, and run payroll — and teaches how to deliver the strategic advisory work that commands £600–£3,500/month retainers.</p>
              </div>

              <div className="callout warn">
                <span className="label">A note on AI and your career</span>
                <p>Routine compliance work (data entry, basic bank reconciliations, simple VAT returns, FRS 105 micro-entity accounts) is rapidly automating. Professional accountability stays with the human accountant, while value migrates to judgement, negotiation, board counsel, and trust. Across 29 modules (8 Foundation + 21 Track A), you build a complete Virtual CFO service line.</p>
              </div>

              <div className="callout tip">
                <span className="label">How each module works</span>
                <p>Every Virtual CFO module includes: <strong>(1) Interactive 5-scene SVG animated explainer</strong> with UK narration &amp; audio cues; <strong>(2) Learning objectives</strong>; <strong>(3) Technical frameworks, live model sheets, client scripts &amp; playbooks</strong>; <strong>(4) Real UK SME case studies</strong>; <strong>(5) Module summary</strong>; and <strong>(6) Proctored Knowledge Check MCQs</strong> (70% pass unlocks the next module).</p>
              </div>
            </section>

            <section id="vcfo-contents" style={{ marginTop: 32 }}>
              <h2>Course 2 Contents — Virtual CFO / Fractional FD</h2>
              <div className="master-toc">
                <h2>Foundation + Track A · 29 Modules</h2>
                {COURSE_2_PARTS.map((part) => (
                  <React.Fragment key={part.key}>
                    <h3>{part.badge} &middot; {part.title}</h3>
                    <ul>
                      {part.modules.map((modId) => (
                        <li key={modId}>
                          <Link href={`/course/${modId}`}>
                            {getModuleCode(modId)} &middot; {MODULE_TITLES[modId]}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </React.Fragment>
                ))}
              </div>
            </section>

            <hr className="sec thick" />

            <section id="tax-welcome">
              <h1 className="book-title">Course 3 · Tax Investigations<br />&amp; <em>Disputes</em></h1>
              <div className="book-sub">A ~40-hour specialist course unlocked after completing Course 2 (Virtual CFO). Built for UK accountants who want to handle HMRC enquiries, disclosures, penalties, ADR, and Tax Tribunals with calm authority.</div>

              <div className="callout info">
                <span className="label">Who this course is for</span>
                <p>Accountants who have completed Course 1 (UK Accounting &amp; Tax) and Course 2 (Virtual CFO / Fractional FD) and want to build one of the highest-margin, most AI-resistant specialisms in UK practice. Assumes full grounding in Income Tax, Corporation Tax, VAT, and CGT, and teaches the strategy, statutory boundaries, and negotiation craft required when HMRC opens a compliance check or alleges fraud.</p>
              </div>

              <div className="callout warn">
                <span className="label">Why this specialism survives AI</span>
                <p>AI can prepare a return; it cannot represent a frightened client across a table from an HMRC inspector. Tax investigation defence is built on judgement under uncertainty, reading statutory boundaries (TMA 1970, FA 2007 Schedule 24, FA 2008 Schedule 36), managing COP8/COP9 risk, and calm settlement negotiation.</p>
              </div>

              <div className="callout tip">
                <span className="label">How each Track B module works</span>
                <p>Every module includes: <strong>(1) Interactive 5-scene SVG animated explainer</strong> with optional UK narration &amp; audio cues; <strong>(2) Learning objectives</strong>; <strong>(3) Statutory frameworks, annotated HMRC enquiry letters &amp; tactical playbooks</strong>; <strong>(4) Real-world UK tax dispute case studies</strong>; <strong>(5) Module summary</strong>; and <strong>(6) Proctored Knowledge Check MCQs</strong> (70% pass unlocks the next module).</p>
              </div>
            </section>

            <section id="tax-contents" style={{ marginTop: 32 }}>
              <h2>Course 3 Contents — Track B · Tax Investigations &amp; Disputes</h2>
              <div className="master-toc">
                <h2>Track B · 20 Specialist Modules</h2>
                {COURSE_3_PARTS.map((part) => (
                  <React.Fragment key={part.key}>
                    <h3>{part.badge} &middot; {part.title}</h3>
                    <ul>
                      {part.modules.map((modId) => (
                        <li key={modId}>
                          <Link href={`/course/${modId}`}>
                            {getModuleCode(modId)} &middot; {MODULE_TITLES[modId]}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </React.Fragment>
                ))}
              </div>
            </section>

          </div>
        </div>
      </div>
    </div>
  )
}
