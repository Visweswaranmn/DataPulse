import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  BarChart3, Sparkles, AlertTriangle, Users, Upload, FileText,
  ArrowRight, Check, ChevronDown,
} from 'lucide-react';
import { useState } from 'react';

const FEATURES = [
  { icon: Sparkles,      title: 'AI-Powered Insights',      desc: 'Google Gemini reads your CSV and surfaces trends, performance signals, and recommendations in plain language.' },
  { icon: AlertTriangle, title: 'Anomaly Detection',         desc: 'Statistical outlier detection flags unusual values before they become costly problems.' },
  { icon: BarChart3,     title: 'Beautiful Analytics',       desc: 'Auto-generated bar, line, and pie charts turn raw rows into clear, shareable visuals.' },
  { icon: Users,         title: 'Team Collaboration',        desc: 'Invite your team with role-based access — Admin, Editor, and Viewer permissions built in.' },
  { icon: Upload,        title: 'Effortless Uploads',        desc: 'Drag and drop CSV or Excel files. We parse, validate, and analyze them automatically.' },
  { icon: FileText,      title: 'Exportable Reports',        desc: 'Every analysis becomes a polished report you can revisit, filter, and export to PDF.' },
];

const PLANS = [
  { name: 'Free',       price: '$0',   tagline: 'For trying things out',   features: ['5 uploads / month', '3 team members', 'Basic AI insights', 'CSV & Excel support'], popular: false },
  { name: 'Pro',        price: '$49',  tagline: 'For growing teams',       features: ['100 uploads / month', '25 team members', 'Advanced AI + anomalies', 'PDF export', 'Priority support'], popular: true },
  { name: 'Enterprise', price: '$299', tagline: 'For scale & security',    features: ['Unlimited uploads', 'Unlimited members', 'Gemini deep analysis', 'SSO & dedicated support', 'Custom SLA'], popular: false },
];

const FAQS = [
  { q: 'What file formats can I upload?', a: 'CSV, XLS, and XLSX files up to 25 MB. We parse and validate them automatically on upload.' },
  { q: 'How does the AI analysis work?', a: 'We profile your dataset statistically, then send a structured summary to Google Gemini, which returns insights, anomalies, and chart recommendations.' },
  { q: 'Is my data secure?', a: 'Every workspace is fully isolated with tenant-scoped access. Files are stored privately and never shared between organizations.' },
  { q: 'Can I cancel anytime?', a: 'Yes — plans are month to month with no lock-in. Downgrade or cancel from the billing page whenever you like.' },
];

const Landing = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* ── Nav ── */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-sm border-b border-gray-100">
        <div className="container-app px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg brand-gradient flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight">DataPulse</span>
          </div>
          <nav className="flex items-center gap-2">
            <Link to="/login" className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors">Sign in</Link>
            <Link to="/register" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-soft transition-colors">Get started</Link>
          </nav>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 dot-grid opacity-50" />
        <div className="relative max-w-3xl mx-auto px-6 pt-28 pb-24 text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium mb-6"
          >
            <Sparkles className="w-3.5 h-3.5" /> Powered by Google Gemini
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.05 }}
            className="text-5xl sm:text-6xl font-bold tracking-tight leading-[1.05] mb-6"
          >
            Turn your data into <span className="text-gradient">intelligence</span>.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.1 }}
            className="text-lg text-gray-600 max-w-xl mx-auto mb-9 leading-relaxed"
          >
            Upload a spreadsheet and get AI-generated insights, anomaly alerts, and beautiful charts in seconds. No setup, no formulas.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.15 }}
            className="flex items-center justify-center gap-3"
          >
            <Link to="/register" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-soft transition-colors">
              Start free trial <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/login" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-700 font-semibold transition-colors">
              Sign in
            </Link>
          </motion.div>
          <p className="text-gray-400 text-xs mt-5">Free 14-day trial · No credit card required</p>
        </div>
      </section>

      {/* ── Features ── */}
      <section className="container-app px-6 py-24">
        <div className="text-center mb-14">
          <h2 className="text-3xl font-bold tracking-tight mb-3">Everything you need to understand your data</h2>
          <p className="text-gray-600 max-w-xl mx-auto">From upload to insight in three clicks — built for teams who'd rather act than wrangle spreadsheets.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.4, delay: (i % 3) * 0.06 }}
              className="card card-interactive shadow-soft p-6"
            >
              <div className="w-11 h-11 rounded-xl bg-indigo-50 flex items-center justify-center mb-4">
                <f.icon className="w-5 h-5 text-indigo-600" strokeWidth={2} />
              </div>
              <h3 className="font-semibold text-gray-900 mb-1.5">{f.title}</h3>
              <p className="text-gray-600 text-sm leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── Pricing ── */}
      <section className="bg-[#F8FAFC] border-y border-gray-100">
        <div className="container-app px-6 py-24">
          <div className="text-center mb-14">
            <h2 className="text-3xl font-bold tracking-tight mb-3">Simple, transparent pricing</h2>
            <p className="text-gray-600">Start free. Upgrade when your team grows.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-4xl mx-auto">
            {PLANS.map((p) => (
              <div key={p.name} className={`relative rounded-2xl p-6 flex flex-col bg-white ${p.popular ? 'border-2 border-indigo-500 shadow-lift' : 'border border-gray-200 shadow-soft'}`}>
                {p.popular && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-indigo-600 text-white text-[11px] font-bold uppercase tracking-wider shadow-soft">Most Popular</span>
                )}
                <h3 className="font-bold text-lg tracking-tight">{p.name}</h3>
                <p className="text-gray-400 text-xs mb-4">{p.tagline}</p>
                <div className="flex items-baseline gap-1 mb-6">
                  <span className="text-3xl font-bold tracking-tight">{p.price}</span>
                  <span className="text-gray-400 text-sm">/month</span>
                </div>
                <ul className="space-y-2.5 mb-6 flex-1">
                  {p.features.map(f => (
                    <li key={f} className="flex items-start gap-2.5 text-sm text-gray-600">
                      <Check className="w-4 h-4 mt-0.5 shrink-0 text-green-600" strokeWidth={2.5} />{f}
                    </li>
                  ))}
                </ul>
                <Link to="/register" className={`w-full py-2.5 rounded-xl text-sm font-semibold text-center transition-colors ${p.popular ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-soft' : 'bg-white hover:bg-gray-50 text-gray-900 border border-gray-300'}`}>
                  Get started
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="max-w-3xl mx-auto px-6 py-24">
        <h2 className="text-3xl font-bold tracking-tight text-center mb-12">Frequently asked questions</h2>
        <div className="space-y-3">
          {FAQS.map((faq, i) => (
            <div key={i} className="card shadow-soft overflow-hidden">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                aria-expanded={openFaq === i}
                aria-controls={`faq-answer-${i}`}
                className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left"
              >
                <span className="font-medium text-gray-900 text-sm">{faq.q}</span>
                <ChevronDown className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${openFaq === i ? 'rotate-180' : ''}`} />
              </button>
              {openFaq === i && (
                <motion.div id={`faq-answer-${i}`} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="px-5 pb-4 -mt-1">
                  <p className="text-gray-600 text-sm leading-relaxed">{faq.a}</p>
                </motion.div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="container-app px-6 pb-24">
        <div className="brand-gradient rounded-3xl px-8 py-14 text-center relative overflow-hidden">
          <div className="absolute inset-0 dot-grid opacity-30" />
          <div className="relative">
            <h2 className="text-3xl font-bold text-white tracking-tight mb-3">Ready to understand your data?</h2>
            <p className="text-indigo-100 mb-8 max-w-md mx-auto">Join thousands of teams making faster, data-backed decisions with DataPulse.</p>
            <Link to="/register" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-indigo-700 font-semibold shadow-soft hover:bg-indigo-50 transition-colors">
              Start your free trial <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-gray-100">
        <div className="container-app px-6 py-12 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg brand-gradient flex items-center justify-center">
              <BarChart3 className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="font-semibold text-gray-900">DataPulse</span>
          </div>
          <p className="text-gray-400 text-sm">© {new Date().getFullYear()} DataPulse. All rights reserved.</p>
          <div className="flex items-center gap-5 text-sm text-gray-500">
            <span className="hover:text-gray-900 cursor-pointer transition-colors">Privacy</span>
            <span className="hover:text-gray-900 cursor-pointer transition-colors">Terms</span>
            <Link to="/login" className="hover:text-gray-900 transition-colors">Sign in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
